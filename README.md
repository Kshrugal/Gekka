# Gekka 月下

A desktop audio controller for macOS and Windows. See what’s playing, inspect the output format and control supported USB DACs. Save a tuning for each output and pair of earphones.

![Live spectrum and DAC controls on a simulated Tanchjim Luna AT](Preview.png)

## Equalizer

Load an AutoEq profile, adjust the curve and choose **Auto recall** to use it when playback starts on this setup. Use shared playback for system EQ. On macOS, the spectrum and meters can also follow TIDAL in Exclusive Mode with EQ bypassed.

![Parametric EQ with the AFUL Performer 7 profile loaded](Equalizer.png)

Use **Match A/B** to compare two tunings at estimated equal levels. The floating player shows the current track, artwork and a seek bar alongside the spectrum and volume.

![Floating player with transport, spectrum and volume](Mini.png)

## Build

- **macOS** — Install Apple's Command Line Tools, then run `./build.sh && open Gekka.app`. The first build downloads a pinned [media adapter](NOTICE.md). EQ and the analyzer require macOS 14.2 or later and system audio recording access.
- **Windows 10 (2004+) or 11 x64** — Install .NET 8 SDK and Visual Studio C++ with the Windows SDK. Run `windows\publish.cmd` in an x64 Native Tools Command Prompt. For system EQ, set up Equalizer APO on your output.

[Guide and compatibility](GUIDE.md) · [More screenshots](GUIDE.md#screenshots) · [Credits](NOTICE.md)
