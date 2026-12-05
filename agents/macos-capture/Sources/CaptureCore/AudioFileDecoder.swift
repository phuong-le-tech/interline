import Foundation
import AVFoundation

/// Native compressed-audio decoding shared by offline transcription and its format checks.
public struct AudioFileDecoder {
    public struct Audio {
        public let sampleRate: Int
        public let channels: Int
        public let samples: [Float]
    }

    static func validate(frames: Int64, rate: Double, channels: UInt32) throws {
        guard frames > 0, rate.isFinite, rate > 0, channels > 0, channels <= 8,
              Double(frames) / rate <= 600,
              Double(frames) * Double(channels) <= 64 * 1024 * 1024 else {
            throw NSError(domain: "AudioImport", code: 1, userInfo: [NSLocalizedDescriptionKey:
                "Audio exceeds the 10 minute or 256 MiB decoded-audio limit; split the recording before importing"])
        }
    }

    public static func read(_ url: URL) throws -> Audio {
        do {
            let file = try AVAudioFile(forReading: url)
            let format = file.processingFormat
            try validate(frames: file.length, rate: format.sampleRate, channels: format.channelCount)
            guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 8192) else {
                throw NSError(domain: "AudioImport", code: 1)
            }
            var samples: [Float] = []
            samples.reserveCapacity(Int(file.length) * Int(format.channelCount))
            while file.framePosition < file.length {
                try file.read(into: buffer, frameCount: AVAudioFrameCount(min(8192, file.length - file.framePosition)))
                guard buffer.frameLength > 0 else { break }
                guard let channels = buffer.floatChannelData else { throw NSError(domain: "AudioImport", code: 2) }
                for frame in 0..<Int(buffer.frameLength) {
                    for channel in 0..<Int(format.channelCount) { samples.append(channels[channel][frame]) }
                }
            }
            return Audio(sampleRate: Int(format.sampleRate), channels: Int(format.channelCount), samples: samples)
        } catch {
            throw NSError(domain: "AudioImport", code: 3,
                          userInfo: [NSLocalizedDescriptionKey: "Cannot decode \(url.pathExtension) audio: \(error.localizedDescription)"])
        }
    }
}
