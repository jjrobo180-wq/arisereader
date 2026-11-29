// swift-tools-version: 5.9
// Capacitor names the package and product from the npm name (arise-local-ai -> AriseLocalAi): keep them matching.
import PackageDescription

let package = Package(
    name: "AriseLocalAi",
    platforms: [.iOS(.v15)],
    products: [
        .library(name: "AriseLocalAi", targets: ["AriseLocalAIPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")
    ],
    targets: [
        .target(
            name: "AriseLocalAIPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm")
            ],
            path: "ios/Sources/AriseLocalAIPlugin"
        )
    ]
)
