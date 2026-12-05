import Foundation

// Run with swiftc Sources/CaptureCore/AudioFileDecoder.swift Tests/AudioFileDecoderCheck.swift -o /tmp/audio-decode-check
@main struct AudioFileDecoderCheck {
    static func main() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: directory) }
        for ext in ["wav", "mp3", "m4a"] {
            let url = directory.appendingPathComponent("tone.\(ext)")
            let encoder = Process()
            encoder.executableURL = URL(fileURLWithPath: "/usr/bin/env")
            encoder.arguments = ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-ar", "44100", "-ac", "2", url.path]
            try encoder.run()
            encoder.waitUntilExit()
            precondition(encoder.terminationStatus == 0, "Cannot generate \(ext) fixture")
            let audio = try AudioFileDecoder.read(url)
            precondition(audio.sampleRate == 44100 && audio.channels == 2, "Wrong \(ext) format")
            precondition(audio.samples.count >= 88000 && audio.samples.contains { abs($0) > 0.01 }, "Empty \(ext) decode")
            print("PASS \(ext)")
        }
        do {
            _ = try AudioFileDecoder.read(directory.appendingPathComponent("invalid.mp3"))
            preconditionFailure("Invalid audio was accepted")
        } catch { precondition(error.localizedDescription.contains("decode")) }
    }
}
