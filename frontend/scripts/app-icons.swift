// One square picture in, the three icons a copy needs out (scripts/app-identity.cjs runs this):
//   mac  a rounded square with the margin macOS icons have; a picture that is already cut out is left as it is
//   ios  the full square with no transparency (iOS cuts the corners itself)
//   web  256 px, for the browser tab and Settings
import AppKit

let args = CommandLine.arguments
guard args.count == 5,
      let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: args[1]) as CFURL, nil),
      let picture = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
    FileHandle.standardError.write(Data("cannot read the icon\n".utf8))
    exit(1)
}

func canvas(_ size: Int, opaque: Bool, _ draw: (CGContext) -> Void) -> CGImage {
    let alpha: CGImageAlphaInfo = opaque ? .noneSkipLast : .premultipliedLast
    let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: alpha.rawValue)!
    context.interpolationQuality = .high
    draw(context)
    return context.makeImage()!
}

func write(_ image: CGImage, _ path: String) {
    let out = CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, "public.png" as CFString, 1, nil)!
    CGImageDestinationAddImage(out, image, nil)
    guard CGImageDestinationFinalize(out) else { exit(1) }
}

let full = CGRect(x: 0, y: 0, width: 1024, height: 1024)

/// Clear corners mean the picture already has a shape of its own.
let small = canvas(64, opaque: false) { $0.draw(picture, in: CGRect(x: 0, y: 0, width: 64, height: 64)) }
let bytes = CFDataGetBytePtr(small.dataProvider!.data!)!
let hasShape = [(0, 0), (63, 0), (0, 63), (63, 63)].allSatisfy { bytes[$0.1 * small.bytesPerRow + $0.0 * 4 + 3] < 128 }

let mac = canvas(1024, opaque: false) { context in
    if hasShape { context.draw(picture, in: full); return }
    let body = full.insetBy(dx: 100, dy: 100)
    context.addPath(CGPath(roundedRect: body, cornerWidth: 185, cornerHeight: 185, transform: nil))
    context.clip()
    context.draw(picture, in: body)
}
let ios = canvas(1024, opaque: true) { context in
    context.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    context.fill(full)
    context.draw(picture, in: full)
}
write(mac, args[2])
write(ios, args[3])
write(canvas(256, opaque: false) { $0.draw(mac, in: CGRect(x: 0, y: 0, width: 256, height: 256)) }, args[4])
