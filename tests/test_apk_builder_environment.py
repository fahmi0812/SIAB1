from pathlib import Path

import pytest

from tools.apk_builder_core.environment import (
    build_tool_env,
    find_android_sdk,
    find_flutter,
    sync_android_local_properties,
)


def test_find_flutter_uses_valid_local_properties_sdk(tmp_path: Path) -> None:
    flutter_project = tmp_path / "flutter_client_code"
    android_dir = flutter_project / "android"
    fake_sdk = tmp_path / "flutter_sdk"
    flutter_bin = fake_sdk / "bin" / "flutter"
    android_dir.mkdir(parents=True)
    flutter_bin.parent.mkdir(parents=True)
    flutter_bin.write_text("#!/usr/bin/env sh\n", encoding="utf-8")
    flutter_bin.chmod(0o755)
    (android_dir / "local.properties").write_text(
        f"flutter.sdk={fake_sdk}\n",
        encoding="utf-8",
    )

    assert find_flutter(flutter_project=flutter_project) == str(flutter_bin)


def test_find_flutter_ignores_stale_local_properties_and_uses_path(
    tmp_path: Path,
    monkeypatch,
) -> None:
    flutter_project = tmp_path / "flutter_client_code"
    android_dir = flutter_project / "android"
    path_dir = tmp_path / "bin"
    flutter_bin = path_dir / "flutter"
    android_dir.mkdir(parents=True)
    path_dir.mkdir(parents=True)
    flutter_bin.write_text("#!/usr/bin/env sh\n", encoding="utf-8")
    flutter_bin.chmod(0o755)
    (android_dir / "local.properties").write_text(
        "flutter.sdk=/missing/flutter/sdk\n",
        encoding="utf-8",
    )
    monkeypatch.setenv("PATH", str(path_dir))

    assert find_flutter(flutter_project=flutter_project) == str(flutter_bin)


def test_build_tool_env_adds_flutter_to_path(tmp_path: Path) -> None:
    flutter_bin = tmp_path / "flutter" / "bin" / "flutter"
    flutter_bin.parent.mkdir(parents=True)
    flutter_bin.write_text("#!/usr/bin/env sh\n", encoding="utf-8")

    env = build_tool_env(None, None, str(flutter_bin))

    assert str(flutter_bin.parent) in env["PATH"]
    assert env["FLUTTER_ROOT"] == str(flutter_bin.parent.parent)


def test_find_android_sdk_uses_tools_android_sdk(
    tmp_path: Path,
    monkeypatch,
) -> None:
    fake_home = tmp_path / "home"
    tools_sdk = fake_home / "tools" / "android-sdk"
    tools_sdk.mkdir(parents=True)
    monkeypatch.delenv("ANDROID_HOME", raising=False)
    monkeypatch.delenv("ANDROID_SDK_ROOT", raising=False)
    monkeypatch.setattr(Path, "home", classmethod(lambda cls: fake_home))

    assert find_android_sdk() == str(tools_sdk)


def test_find_android_sdk_uses_valid_local_properties(
    tmp_path: Path,
    monkeypatch,
) -> None:
    fake_home = tmp_path / "home"
    fake_home.mkdir()
    kiosk_project = tmp_path / "android-kiosk"
    kiosk_project.mkdir()
    local_sdk = tmp_path / "custom-sdk"
    local_sdk.mkdir()
    (kiosk_project / "local.properties").write_text(
        f"sdk.dir={local_sdk}\n",
        encoding="utf-8",
    )
    monkeypatch.delenv("ANDROID_HOME", raising=False)
    monkeypatch.delenv("ANDROID_SDK_ROOT", raising=False)
    monkeypatch.setattr(Path, "home", classmethod(lambda cls: fake_home))

    assert find_android_sdk(kiosk_project) == str(local_sdk)


def test_find_android_sdk_ignores_stale_local_properties(
    tmp_path: Path,
    monkeypatch,
) -> None:
    fake_home = tmp_path / "home"
    tools_sdk = fake_home / "tools" / "android-sdk"
    tools_sdk.mkdir(parents=True)
    kiosk_project = tmp_path / "android-kiosk"
    kiosk_project.mkdir()
    (kiosk_project / "local.properties").write_text(
        "sdk.dir=/home/fahmiagent/Android/Sdk\n",
        encoding="utf-8",
    )
    monkeypatch.delenv("ANDROID_HOME", raising=False)
    monkeypatch.delenv("ANDROID_SDK_ROOT", raising=False)
    monkeypatch.setattr(Path, "home", classmethod(lambda cls: fake_home))

    assert find_android_sdk(kiosk_project) == str(tools_sdk)


def test_sync_android_local_properties_preserves_other_keys_and_escapes_windows(
    tmp_path: Path,
    monkeypatch,
) -> None:
    project_dir = tmp_path / "android-kiosk"
    project_dir.mkdir()
    local_props = project_dir / "local.properties"
    local_props.write_text(
        "# comment\norg.gradle.demo=true\nsdk.dir=/stale/sdk\n",
        encoding="utf-8",
    )

    monkeypatch.setattr("tools.apk_builder_core.environment.platform.system", lambda: "Linux")
    written = sync_android_local_properties(project_dir, "/home/fahmi/tools/android-sdk")
    assert written == local_props
    assert local_props.read_text(encoding="utf-8") == (
        "# comment\norg.gradle.demo=true\nsdk.dir=/home/fahmi/tools/android-sdk\n"
    )

    monkeypatch.setattr("tools.apk_builder_core.environment.platform.system", lambda: "Windows")
    sync_android_local_properties(project_dir, r"C:\Android\Sdk")
    assert "sdk.dir=C:\\\\Android\\\\Sdk\n" in local_props.read_text(encoding="utf-8")
    assert "org.gradle.demo=true\n" in local_props.read_text(encoding="utf-8")


def test_sync_android_local_properties_dedupes_and_rejects_invalid_sdk(
    tmp_path: Path,
    monkeypatch,
) -> None:
    project_dir = tmp_path / "android-kiosk"
    project_dir.mkdir()
    local_props = project_dir / "local.properties"
    local_props.write_text(
        "sdk.dir=/old/one\norg.gradle.demo=true\nsdk.dir=/old/two\n",
        encoding="utf-8",
    )
    monkeypatch.setattr("tools.apk_builder_core.environment.platform.system", lambda: "Linux")

    sync_android_local_properties(project_dir, "  /valid/android-sdk  ")
    assert local_props.read_text(encoding="utf-8") == (
        "sdk.dir=/valid/android-sdk\norg.gradle.demo=true\n"
    )

    for bad_value in ("", "   ", "/bad\nsdk.dir=/evil", "/bad\r/sdk"):
        with pytest.raises(ValueError):
            sync_android_local_properties(project_dir, bad_value)


def test_find_android_sdk_unescapes_spaces_and_requires_dir(
    tmp_path: Path,
    monkeypatch,
) -> None:
    fake_home = tmp_path / "home"
    fake_home.mkdir()
    kiosk_project = tmp_path / "android-kiosk"
    kiosk_project.mkdir()
    spaced_sdk = tmp_path / "android sdk"
    spaced_sdk.mkdir()
    escaped_path = str(spaced_sdk).replace(" ", r"\ ")
    (kiosk_project / "local.properties").write_text(
        f"sdk.dir={escaped_path}\n",
        encoding="utf-8",
    )
    monkeypatch.delenv("ANDROID_HOME", raising=False)
    monkeypatch.delenv("ANDROID_SDK_ROOT", raising=False)
    monkeypatch.setattr(Path, "home", classmethod(lambda cls: fake_home))

    assert find_android_sdk(kiosk_project) == str(spaced_sdk)

    # Regular file instead of directory must be ignored
    not_a_dir = tmp_path / "not-a-dir"
    not_a_dir.write_text("file", encoding="utf-8")
    (kiosk_project / "local.properties").write_text(
        f"sdk.dir={not_a_dir}\n",
        encoding="utf-8",
    )
    assert find_android_sdk(kiosk_project) is None
