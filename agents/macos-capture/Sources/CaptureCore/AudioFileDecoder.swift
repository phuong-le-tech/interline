import Foundation
import AVFoundation

/// Native compressed-audio decoding shared by offline transcription and its format checks.
public struct AudioFileDecoder {
    public struct Audio {
        public let sampleRate: Int
        public let channels: Int
        public let samples: [Float]
    }

    public static func read(_ url: URL) throws -> Audio {
        do {
            let file = try AVAudioFile(forReading: url)
            let format = file.processingFormat
            guard file.length > 0, file.length <= 48_000 * 60 * 60 * 4,
                  let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 8192) else {
                throw NSError(domain: "AudioImport", code: 1)
            }
            var samples: [Float] = []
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
