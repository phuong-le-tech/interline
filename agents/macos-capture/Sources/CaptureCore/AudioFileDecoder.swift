import Foundation
import AVFoundation

/// Synchronous native decode with bounded buffers and a continuous 16 kHz mono sample clock.
public struct AudioFileDecoder {
    static func validate(frames: Int64, rate: Double, channels: UInt32) throws {
        guard frames > 0, rate.isFinite, rate > 0, channels > 0, channels <= 8,
              Double(frames) / rate <= 3 * 60 * 60 else {
            throw failure("Audio must contain at most 3 hours and eight channels")
        }
    }

    private static func failure(_ message: String) -> NSError {
        NSError(domain: "AudioImport", code: 1, userInfo: [NSLocalizedDescriptionKey: message])
    }

    private static func open(_ url: URL) throws -> AVAudioFile {
        let size = (try FileManager.default.attributesOfItem(atPath: url.path)[.size] as? NSNumber)?.int64Value ?? 0
        guard size > 0, size <= 100 * 1024 * 1024 else { throw failure("Audio must be at most 100 MiB") }
        let file = try AVAudioFile(forReading: url)
        try validate(frames: file.length, rate: file.processingFormat.sampleRate, channels: file.processingFormat.channelCount)
        return file
    }

    public static func durationSamples(_ url: URL) throws -> Int {
        let file = try open(url)
        return Int((Double(file.length) / file.processingFormat.sampleRate * 16000).rounded())
    }

    /// The callback consumes each 100 ms frame before more audio is decoded; it must not retain the whole file.
    @discardableResult
    public static func frames(_ url: URL, stream: UInt8, emit: (AudioFrame) throws -> Void) throws -> Int {
        do {
            let file = try open(url)
            let format = file.processingFormat
            let target = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 16000, channels: 1, interleaved: false)!
            guard let converter = AVAudioConverter(from: format, to: target),
                  let input = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 8192),
                  let output = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: 80000) else {
                throw failure("Cannot initialize audio conversion")
            }
            var offset = 0
            var total = 0
            var carry: [Int16] = []
            var readError: Error?
            while true {
                var conversionError: NSError?
                let status = converter.convert(to: output, error: &conversionError) { requested, state in
                    do {
                        let remaining = file.length - file.framePosition
                        if remaining <= 0 { state.pointee = .endOfStream; return nil }
                        try file.read(into: input, frameCount: min(requested, input.frameCapacity, AVAudioFrameCount(min(remaining, 8192))))
                        state.pointee = input.frameLength > 0 ? .haveData : .endOfStream
                        return input.frameLength > 0 ? input : nil
                    } catch { readError = error; state.pointee = .endOfStream; return nil }
                }
                if let readError { throw readError }
                if let conversionError { throw conversionError }
                if status == .error { throw failure("Audio conversion failed") }
                guard let samples = output.floatChannelData?[0] else { throw failure("Cannot read converted audio") }
                let count = Int(output.frameLength)
                total += count
                guard total <= 3 * 60 * 60 * 16000 else { throw failure("Audio exceeds the 3 hour limit") }
                for index in 0..<count {
                    carry.append(Int16(max(-32768, min(32767, (samples[index] * 32768).rounded()))))
                    if carry.count == 1600 {
                        try emit(AudioFrame(stream: stream, flags: 0, seq: UInt32(offset / 1600),
                                            firstSample: UInt64(offset), hostTimeNS: 0, pcm: carry))
                        offset += 1600
                        carry.removeAll(keepingCapacity: true)
                    }
                }
                if status == .endOfStream { break }
                if count == 0 { throw failure("Audio decoder made no progress") }
            }
            if !carry.isEmpty {
                carry += [Int16](repeating: 0, count: 1600 - carry.count)
                try emit(AudioFrame(stream: stream, flags: 0, seq: UInt32(offset / 1600),
                                    firstSample: UInt64(offset), hostTimeNS: 0, pcm: carry))
            }
            return total
        } catch {
            throw failure("Cannot decode \(url.pathExtension) audio: \(error.localizedDescription)")
        }
    }
}
