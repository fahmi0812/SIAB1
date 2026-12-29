#![forbid(unsafe_code)]
//! CLI and persistent NDJSON stdio worker for `siab1-irt-rs`.

#[global_allocator]
static GLOBAL: mimalloc::MiMalloc = mimalloc::MiMalloc;

use serde::{Deserialize, Serialize};
use siab1_irt_rs::{Irt2plJmlSolver, IrtError, IrtMatrixInput, ItemParameters};
use std::env;
use std::fs;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::process::ExitCode;
use std::time::Instant;

/// Point-in-time process memory snapshot read from Linux `/proc/self/*`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct ProcMemSnapshot {
    label: String,
    rss_kib: u64,
    pss_kib: u64,
    private_dirty_kib: u64,
    vm_hwm_kib: u64,
}

fn parse_kib_value(line: &str) -> Option<u64> {
    let mut parts = line.split_whitespace();
    let _key = parts.next()?;
    parts.next()?.parse::<u64>().ok()
}

fn read_self_mem(label: &str) -> io::Result<ProcMemSnapshot> {
    let smaps_raw = fs::read_to_string("/proc/self/smaps_rollup")?;
    let status_raw = fs::read_to_string("/proc/self/status")?;

    let mut rss_kib = 0u64;
    let mut pss_kib = 0u64;
    let mut private_dirty_kib = 0u64;
    for line in smaps_raw.lines() {
        if line.starts_with("Rss:") {
            if let Some(val) = parse_kib_value(line) {
                rss_kib = val;
            }
        } else if line.starts_with("Pss:") {
            if let Some(val) = parse_kib_value(line) {
                pss_kib = val;
            }
        } else if line.starts_with("Private_Dirty:") {
            if let Some(val) = parse_kib_value(line) {
                private_dirty_kib = val;
            }
        }
    }

    let mut vm_hwm_kib = 0u64;
    for line in status_raw.lines() {
        if line.starts_with("VmHWM:") {
            if let Some(val) = parse_kib_value(line) {
                vm_hwm_kib = val;
            }
            break;
        }
    }

    Ok(ProcMemSnapshot {
        label: label.to_owned(),
        rss_kib,
        pss_kib,
        private_dirty_kib,
        vm_hwm_kib,
    })
}

#[derive(Debug, Serialize)]
struct IrtWorkerResponse {
    ok: bool,
    n_students: usize,
    n_items: usize,
    iterations: usize,
    converged: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    threads: Option<usize>,
    loops: usize,
    elapsed_ms: f64,
    items: Vec<ItemParameters>,
    #[serde(skip_serializing_if = "Option::is_none")]
    mem: Option<ProcMemSnapshot>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Debug, Deserialize)]
struct StdioIrtRequest {
    #[serde(default)]
    op: Option<String>,
    #[serde(default)]
    response_matrix: Option<Vec<Vec<Option<f64>>>>,
    #[serde(default)]
    input: Option<String>,
    #[serde(default)]
    threads: Option<usize>,
    #[serde(default = "default_loops")]
    loops: usize,
    #[serde(default)]
    measure_mem: bool,
}

fn default_loops() -> usize {
    1
}

fn parse_flag_value(args: &[String], idx: &mut usize, flag: &str) -> Result<String, IrtError> {
    *idx += 1;
    args.get(*idx)
        .cloned()
        .ok_or_else(|| IrtError::InvalidArgument(format!("missing value for {flag}")))
}

fn maybe_mem(enabled: bool, label: &str) -> Option<ProcMemSnapshot> {
    if enabled {
        read_self_mem(label).ok()
    } else {
        None
    }
}

fn run_estimation(
    matrix: &[Vec<Option<f64>>],
    threads: Option<usize>,
    loops: usize,
    measure_mem: bool,
) -> Result<IrtWorkerResponse, IrtError> {
    let loops = loops.max(1);
    let t0 = Instant::now();
    let mut last = None;
    for _ in 0..loops {
        last = Some(Irt2plJmlSolver::estimate_item_parameters(matrix, threads)?);
    }
    let res = last.expect("loops >= 1");
    let elapsed_ms = t0.elapsed().as_secs_f64() * 1000.0;

    Ok(IrtWorkerResponse {
        ok: true,
        n_students: res.n_students,
        n_items: res.n_items,
        iterations: res.iterations,
        converged: res.converged,
        threads,
        loops,
        elapsed_ms: (elapsed_ms * 1000.0).round() / 1000.0,
        items: res.items,
        mem: maybe_mem(measure_mem, "irt_worker"),
        error: None,
    })
}

fn error_response(err: IrtError) -> IrtWorkerResponse {
    IrtWorkerResponse {
        ok: false,
        n_students: 0,
        n_items: 0,
        iterations: 0,
        converged: false,
        threads: None,
        loops: 0,
        elapsed_ms: 0.0,
        items: Vec::new(),
        mem: None,
        error: Some(err.to_string()),
    }
}

fn run_stdio(default_threads: Option<usize>, default_measure_mem: bool) -> Result<(), IrtError> {
    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut out = stdout.lock();
    let mut reader = BufReader::new(stdin.lock());
    let mut line = String::new();

    loop {
        line.clear();
        let n = reader.read_line(&mut line)?;
        if n == 0 {
            break;
        }
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }

        let resp = match serde_json::from_str::<StdioIrtRequest>(trimmed) {
            Ok(req) => {
                let op = req.op.as_deref().unwrap_or("estimate");
                if matches!(op, "shutdown" | "exit" | "quit") {
                    let bye = IrtWorkerResponse {
                        ok: true,
                        n_students: 0,
                        n_items: 0,
                        iterations: 0,
                        converged: true,
                        threads: req.threads.or(default_threads),
                        loops: 0,
                        elapsed_ms: 0.0,
                        items: Vec::new(),
                        mem: maybe_mem(req.measure_mem || default_measure_mem, "irt_shutdown"),
                        error: None,
                    };
                    serde_json::to_writer(&mut out, &bye)?;
                    out.write_all(b"\n")?;
                    out.flush()?;
                    break;
                } else if op == "ping" {
                    IrtWorkerResponse {
                        ok: true,
                        n_students: 0,
                        n_items: 0,
                        iterations: 0,
                        converged: true,
                        threads: req.threads.or(default_threads),
                        loops: 0,
                        elapsed_ms: 0.0,
                        items: Vec::new(),
                        mem: maybe_mem(req.measure_mem || default_measure_mem, "irt_ping"),
                        error: None,
                    }
                } else {
                    let threads = req.threads.or(default_threads);
                    let measure_mem = req.measure_mem || default_measure_mem;
                    let matrix_res = if let Some(m) = req.response_matrix {
                        Ok(m)
                    } else if let Some(path) = req.input {
                        fs::read_to_string(&path)
                            .map_err(IrtError::Io)
                            .and_then(|s| {
                                serde_json::from_str::<IrtMatrixInput>(&s)
                                    .map(|inp| inp.response_matrix)
                                    .map_err(IrtError::Json)
                            })
                    } else {
                        Err(IrtError::InvalidArgument(
                            "stdio request requires 'response_matrix' or 'input' path".to_owned(),
                        ))
                    };

                    match matrix_res
                        .and_then(|m| run_estimation(&m, threads, req.loops, measure_mem))
                    {
                        Ok(r) => r,
                        Err(err) => error_response(err),
                    }
                }
            }
            Err(err) => error_response(IrtError::Json(err)),
        };

        serde_json::to_writer(&mut out, &resp)?;
        out.write_all(b"\n")?;
        out.flush()?;
    }

    Ok(())
}

fn run_cli() -> Result<(), IrtError> {
    let args: Vec<String> = env::args().skip(1).collect();
    let mut input: Option<String> = None;
    let mut stdio = false;
    let mut threads: Option<usize> = None;
    let mut loops = 1usize;
    let mut measure_mem = false;

    let mut idx = 0usize;
    while idx < args.len() {
        match args[idx].as_str() {
            "--input" | "-i" => input = Some(parse_flag_value(&args, &mut idx, "--input")?),
            "--stdio" => stdio = true,
            "--threads" | "-t" => {
                let raw = parse_flag_value(&args, &mut idx, "--threads")?;
                let parsed = raw.parse::<usize>().map_err(|_| {
                    IrtError::InvalidArgument(format!("invalid --threads integer '{raw}'"))
                })?;
                if parsed == 0 {
                    return Err(IrtError::InvalidArgument(
                        "--threads must be >= 1".to_owned(),
                    ));
                }
                threads = Some(parsed);
            }
            "--loop" | "--loops" => {
                let raw = parse_flag_value(&args, &mut idx, "--loop")?;
                loops = raw.parse::<usize>().map_err(|_| {
                    IrtError::InvalidArgument(format!("invalid --loop integer '{raw}'"))
                })?;
            }
            "--measure-mem" => measure_mem = true,
            other => {
                return Err(IrtError::InvalidArgument(format!(
                    "unrecognized argument '{other}'"
                )));
            }
        }
        idx += 1;
    }

    if stdio {
        return run_stdio(threads, measure_mem);
    }

    let input_src = input.ok_or_else(|| {
        IrtError::InvalidArgument(
            "usage: irt_worker --input <json|-> [--threads N] [--loop N] [--measure-mem] | --stdio"
                .to_owned(),
        )
    })?;

    let raw = if input_src == "-" {
        let mut buf = String::new();
        io::stdin().read_to_string(&mut buf)?;
        buf
    } else {
        fs::read_to_string(&input_src)?
    };

    let parsed: IrtMatrixInput = serde_json::from_str(&raw)?;
    let effective_threads = threads.or(parsed.threads);
    let resp = run_estimation(&parsed.response_matrix, effective_threads, loops, measure_mem)?;
    println!("{}", serde_json::to_string(&resp)?);
    Ok(())
}

fn main() -> ExitCode {
    match run_cli() {
        Ok(()) => ExitCode::SUCCESS,
        Err(err) => {
            eprintln!("error: {err}");
            ExitCode::FAILURE
        }
    }
}
