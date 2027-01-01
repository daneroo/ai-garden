// Records the sound of one app (never the screen) to a WAV file.
// Waits for the first sound, then stops after a long silence.
// usage: grab <app name> <out.wav> [silence seconds] [max seconds]
import AVFoundation
import ScreenCaptureKit

let args = CommandLine.arguments
guard args.count >= 3 else { print("usage: grab <app name> <out.wav> [silence] [max]"); exit(2) }
let quietLimit = args.count > 3 ? Double(args[3])! : 15
let maxSeconds = args.count > 4 ? Double(args[4])! : 1800
setvbuf(stdout, nil, _IOLBF, 0)

guard CGPreflightScreenCaptureAccess() else {
  print("NOT ALLOWED: needs Screen & System Audio Recording permission")
  if args.contains("--ask") { CGRequestScreenCaptureAccess() }
  exit(3)
}

final class Recorder: NSObject, SCStreamOutput, SCStreamDelegate {
  var file: AVAudioFile?
  var heard = false
  var quiet = 0.0, total = 0.0, peak: Float = 0, nextReport = 10.0
  let began = Date()

  func stream(_ s: SCStream, didStopWithError error: Error) { print("STOPPED: \(error)"); finish(1) }

  func stream(_ s: SCStream, didOutputSampleBuffer b: CMSampleBuffer, of type: SCStreamOutputType) {
    guard type == .audio, b.isValid, let desc = b.formatDescription else { return }
    let format = AVAudioFormat(cmAudioFormatDescription: desc)
    try? b.withAudioBufferList { list, _ in
      guard let pcm = AVAudioPCMBuffer(pcmFormat: format, bufferListNoCopy: list.unsafePointer) else { return }
      take(pcm, format)
    }
  }

  func take(_ pcm: AVAudioPCMBuffer, _ format: AVAudioFormat) {
    let seconds = Double(pcm.frameLength) / format.sampleRate
    let loud = level(pcm)
    if loud > 0.001 {
      if !heard { print("sound: recording") }
      heard = true; quiet = 0
    } else { quiet += seconds }
    if heard {
      do {
        if file == nil {
          file = try AVAudioFile(forWriting: URL(fileURLWithPath: args[2]), settings: [
            AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: format.sampleRate,
            AVNumberOfChannelsKey: format.channelCount, AVLinearPCMBitDepthKey: 24,
          ], commonFormat: format.commonFormat, interleaved: format.isInterleaved)
        }
        try file!.write(from: pcm)
      } catch { print("WRITE FAILED: \(error)"); finish(1) }
      total += seconds; peak = max(peak, loud)
      if total >= nextReport {
        print(String(format: "%4.0f s  peak %.1f dB", total, 20 * log10(peak))); peak = 0; nextReport += 10
      }
      if quiet >= quietLimit { print("silence: done, \(Int(total)) s"); finish(0) }
    }
    if Date().timeIntervalSince(began) >= maxSeconds { print(heard ? "time is up" : "NO SOUND heard"); finish(heard ? 0 : 4) }
  }

  func level(_ pcm: AVAudioPCMBuffer) -> Float {
    guard let data = pcm.floatChannelData else { return 0 }
    var top: Float = 0
    for c in 0..<(format(pcm).isInterleaved ? 1 : Int(format(pcm).channelCount)) {
      for i in 0..<Int(pcm.frameLength) { top = max(top, abs(data[c][i])) }
    }
    return top
  }
  func format(_ pcm: AVAudioPCMBuffer) -> AVAudioFormat { pcm.format }

  func finish(_ code: Int32) { file = nil; exit(code) }
}

let recorder = Recorder()
var stream: SCStream!
Task {
  do {
    let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false)
    let apps = content.applications.filter { $0.applicationName.hasPrefix(args[1]) }
    guard !apps.isEmpty, let display = content.displays.first else { print("\(args[1]) is not running"); exit(5) }
    let config = SCStreamConfiguration()
    config.capturesAudio = true
    config.sampleRate = 48000
    config.channelCount = 2
    config.width = 2; config.height = 2
    stream = SCStream(filter: SCContentFilter(display: display, including: apps, exceptingWindows: []),
                      configuration: config, delegate: recorder)
    try stream.addStreamOutput(recorder, type: .audio, sampleHandlerQueue: DispatchQueue(label: "audio"))
    try await stream.startCapture()
    print("listening to \(apps.map(\.applicationName).joined(separator: ", "))")
  } catch { print("FAILED: \(error)"); exit(1) }
}
signal(SIGINT, SIG_IGN)
let stop = DispatchSource.makeSignalSource(signal: SIGINT)
stop.setEventHandler { recorder.finish(0) }
stop.resume()
dispatchMain()
