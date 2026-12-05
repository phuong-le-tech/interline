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
        let longURL = directory.appendingPathComponent("two-hours.wav")
        let dataSize: UInt32 = 7200 * 44100 * 2 * 2
        var header = Data()
        func ascii(_ value: String) { header.append(contentsOf: value.utf8) }
        func u32(_ value: UInt32) { var v = value.littleEndian; withUnsafeBytes(of: &v) { header.append(contentsOf: $0) } }
        func u16(_ value: UInt16) { var v = value.littleEndian; withUnsafeBytes(of: &v) { header.append(contentsOf: $0) } }
        ascii("RIFF"); u32(dataSize + 36); ascii("WAVEfmt "); u32(16); u16(1); u16(2)
        u32(44100); u32(176400); u16(4); u16(16); ascii("data"); u32(dataSize)
        try header.write(to: longURL)
        let sparse = try FileHandle(forWritingTo: longURL)
        try sparse.truncate(atOffset: UInt64(dataSize) + 44); try sparse.close()
        do {
            try AudioFileDecoder.validate(frames: 7200 * 44100, rate: 44100, channels: 2)
            preconditionFailure("Two-hour metadata must be rejected")
        } catch { precondition(error.localizedDescription.contains("limit")) }
        do {
            _ = try AudioFileDecoder.read(longURL)
            preconditionFailure("Two-hour stereo input exceeded memory limits without rejection")
        } catch { precondition(error.localizedDescription.contains("limit"), "Expected clear length limit error") }
        print("PASS rejects two-hour stereo audio before decoding")
        do {
            _ = try AudioFileDecoder.read(directory.appendingPathComponent("invalid.mp3"))
            preconditionFailure("Invalid audio was accepted")
        } catch { precondition(error.localizedDescription.contains("decode")) }
    }
}
