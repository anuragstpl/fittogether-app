// swift-tools-version:5.9

import PackageDescription

let package = Package(
    name: "tauri-plugin-mobilekit",
    platforms: [
        .macOS(.v10_13),
        .iOS(.v15),
    ],
    products: [
        .library(
            name: "tauri-plugin-mobilekit",
            type: .static,
            targets: ["tauri-plugin-mobilekit"])
    ],
    dependencies: [
        .package(name: "Tauri", path: "../.tauri/tauri-api"),
        // Anonymous usage stats; FirebaseAnalyticsCore has no IDFA support.
        .package(url: "https://github.com/firebase/firebase-ios-sdk.git", from: "13.3.0"),
    ],
    targets: [
        .target(
            name: "tauri-plugin-mobilekit",
            dependencies: [
                .byName(name: "Tauri"),
                .product(name: "FirebaseCore", package: "firebase-ios-sdk"),
                .product(name: "FirebaseAnalyticsCore", package: "firebase-ios-sdk"),
            ],
            path: "Sources")
    ]
)
