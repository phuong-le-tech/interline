import Foundation

// Run with swiftc Sources/CaptureCore/*.swift Tests/AudioFileDecoderCheck.swift -o /tmp/audio-decode-check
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
            var count = 0
            var voiced = false
            let total = try AudioFileDecoder.frames(url, stream: 1) { frame in
                precondition(frame.firstSample == UInt64(count), "Non-contiguous \(ext) frames")
                precondition(frame.pcm.count <= 1600, "Unbounded \(ext) frame")
                count += frame.pcm.count
                voiced = voiced || frame.pcm.contains { abs(Int($0)) > 300 }
            }
            precondition(abs(total - 16000) < 512 && voiced, "Wrong normalized \(ext) decode")
            print("PASS \(ext)")
        }
        let longURL = directory.appendingPathComponent("two-hours.wav")
        let dataSize: UInt32 = 7200 * 4000 * 2
        var header = Data()
        func ascii(_ value: String) { header.append(contentsOf: value.utf8) }
        func u32(_ value: UInt32) { var v = value.littleEndian; withUnsafeBytes(of: &v) { header.append(contentsOf: $0) } }
        func u16(_ value: UInt16) { var v = value.littleEndian; withUnsafeBytes(of: &v) { header.append(contentsOf: $0) } }
        ascii("RIFF"); u32(dataSize + 36); ascii("WAVEfmt "); u32(16); u16(1); u16(1)
        u32(4000); u32(8000); u16(2); u16(16); ascii("data"); u32(dataSize)
        try header.write(to: longURL)
        let sparse = try FileHandle(forWritingTo: longURL)
        try sparse.truncate(atOffset: UInt64(dataSize) + 44); try sparse.close()
        var count = 0
        var finalCount = 0
        var lastEnd: UInt64 = 0
        var policy = STTPolicy()
        policy.partials = false
        let chunker = try RegionChunker(stream: 1, policy: policy, detector: AlwaysSpeech(), model: "test",
            decode: { _, _ in DecodedText(text: "speech", language: "en", avgLogprob: nil) }, emit: { event in
                if case let .final(_, _, start, end, _, _, _, _) = event {
                    precondition(start < end && end > lastEnd, "Segment timestamps restarted at a decode boundary")
                    finalCount += 1; lastEnd = end
                }
            })
        let total = try AudioFileDecoder.frames(longURL, stream: 1) { frame in
            precondition(frame.firstSample == UInt64(count) && frame.pcm.count <= 1600, "Long audio frames are not bounded and contiguous")
            count += frame.pcm.count
            chunker.process(frame)
        }
        chunker.flush()
        precondition(abs(total - 7200 * 16000) < 512 && finalCount > 200 && lastEnd > 7190 * 16000,
                     "Long audio lost samples or segment offsets")
        try AudioFileDecoder.validate(frames: 10800 * 4000, rate: 4000, channels: 1)
        do {
            try AudioFileDecoder.validate(frames: 10801 * 4000, rate: 4000, channels: 1)
            preconditionFailure("Audio beyond three hours must be rejected")
        } catch { precondition(error.localizedDescription.contains("3 hour")) }
        print("PASS two-hour bounded frames and segment offsets; rejects beyond three hours")
        let oversized = try FileHandle(forWritingTo: longURL)
        try oversized.truncate(atOffset: 100 * 1024 * 1024 + 1); try oversized.close()
        do {
            _ = try AudioFileDecoder.frames(longURL, stream: 1) { _ in preconditionFailure("Oversized input decoded samples") }
            preconditionFailure("Audio beyond 100 MiB must be rejected")
        } catch { precondition(error.localizedDescription.contains("100 MiB")) }
        print("PASS rejects oversized input before decoding")
        do {
            _ = try AudioFileDecoder.frames(directory.appendingPathComponent("invalid.mp3"), stream: 1) { _ in }
            preconditionFailure("Invalid audio was accepted")
        } catch { precondition(error.localizedDescription.contains("decode")) }
    }
}

final class AlwaysSpeech: SpeechDetector {
    static let windowSamples = 512
    func speechProbabilities(_ samples: [Int16]) -> [Float] {
        Array(repeating: 1, count: samples.count / Self.windowSamples)
    }
}
