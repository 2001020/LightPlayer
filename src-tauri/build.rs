fn main() {
    link_clang_runtime();
    build_native_rail();
    tauri_build::build()
}

/// native/Rail.swift: the folded sidebar's views as a SwiftUI control with
/// the system's Liquid Glass (macOS 26), built into a static library and
/// linked with the Swift runtime the system ships.
fn build_native_rail() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("macos") {
        return;
    }
    use std::path::PathBuf;
    use std::process::Command;
    let src = "native/Rail.swift";
    println!("cargo:rerun-if-changed={src}");
    let out = PathBuf::from(std::env::var("OUT_DIR").unwrap());
    let arch = match std::env::var("CARGO_CFG_TARGET_ARCH").as_deref() {
        Ok("aarch64") => "arm64",
        _ => "x86_64",
    };
    let xcrun = |args: &[&str]| -> String {
        let o = Command::new("xcrun").args(args).output().expect("xcrun");
        assert!(o.status.success(), "xcrun {args:?} failed");
        String::from_utf8_lossy(&o.stdout).trim().to_string()
    };
    let sdk = xcrun(&["--sdk", "macosx", "--show-sdk-path"]);
    let swiftc = xcrun(&["--sdk", "macosx", "--find", "swiftc"]);
    let lib = out.join("libLPRail.a");
    let status = Command::new(&swiftc)
        .args(["-emit-library", "-static", "-parse-as-library", "-module-name", "LPRail", "-swift-version", "5", "-O"])
        .args(["-target", &format!("{arch}-apple-macos12.0"), "-sdk", &sdk])
        .arg("-module-cache-path")
        .arg(out.join("swift-module-cache"))
        .arg("-o")
        .arg(&lib)
        .arg(src)
        .status()
        .expect("swiftc");
    assert!(status.success(), "swiftc failed on {src}");
    println!("cargo:rustc-link-search=native={}", out.display());
    println!("cargo:rustc-link-lib=static=LPRail");
    // The Swift runtime: the system's (/usr/lib/swift), and the toolchain's
    // compatibility shims for older systems.
    let toolchain = PathBuf::from(&swiftc).parent().unwrap().parent().unwrap().join("lib/swift/macosx");
    println!("cargo:rustc-link-search=native={}", toolchain.display());
    println!("cargo:rustc-link-search=native={sdk}/usr/lib/swift");
    println!("cargo:rustc-link-arg=-Wl,-rpath,/usr/lib/swift");
    for fw in ["SwiftUI", "AppKit", "Combine", "Foundation"] {
        println!("cargo:rustc-link-lib=framework={fw}");
    }
}

/// whisper.cpp's Metal code checks the system version with `@available`,
/// which newer Xcode compiles to a call into clang's runtime library. Rust
/// links without the C compiler's default libraries, so name it here.
fn link_clang_runtime() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("macos") {
        return;
    }
    let Ok(out) = std::process::Command::new("clang").arg("--print-resource-dir").output() else {
        return;
    };
    let dir = std::path::Path::new(String::from_utf8_lossy(&out.stdout).trim()).join("lib").join("darwin");
    if dir.join("libclang_rt.osx.a").exists() {
        println!("cargo:rustc-link-search=native={}", dir.display());
        println!("cargo:rustc-link-lib=static=clang_rt.osx");
    }
}
