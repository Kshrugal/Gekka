# Gekka guide

Open Live and drag the dial vertically, use the arrow keys with the dial focused, or tap − and +. USB hardware controls affect the DAC immediately. Other devices use system volume if available. Selecting an output in Gekka leaves the OS default unchanged.

## Everyday controls

- Choose **Floating player** beside Rescan or enable its shortcut. Drag the title bar to move the window. Expand or Escape returns to the full deck. The track card and transport follow the system’s current media session, which may differ from the monitored output. Volume steps control the selected output.
- Enable **Global shortcuts** in Settings. Hold Control and Option on macOS or Ctrl and Alt on Windows. G toggles the floating player, E toggles EQ, and A or B applies that bank while shared EQ is running. Applying a bank also updates enabled automatic recall. Shortcut conflicts can prevent registration.
- **Monitor → Session** totals reported playback time per selected output name while Gekka runs. Open streams may count silence. Reset clears the totals. No listening history is written to disk.
- **Settings → Efficiency mode** slows the analyzer, meters, globe animation and fast DAC polling. Audio processing stays at the device rate.

### Now playing

Start a track in TIDAL and open the floating player. Check the source label before using previous, play/pause or next. Another app can take over the system session. The track timer pauses with playback. Session time below the spectrum measures output activity separately.

Drag the progress bar to seek when the player supplies a timeline and supports seeking. Missing duration or artwork leaves a disabled timeline or a record icon. Hover over truncated text for the full title or artist and album. Gekka reads the artwork from the system session while Mini is open. It does not search online for covers or save your listening history.

On macOS the adapter depends on an unofficial system interface that can change. Windows uses the system media session API. The commands are separate from EQ, USB and the spectrum tap. To verify Exclusive Mode with hardware, check the owner in Monitor, switch to Mini, pause and resume, seek, and check previous and next. Verify the owner remains TIDALPlayer, the DAC volume is unchanged and EQ stays bypassed. Rates can change between tracks.

### App mixer

Open **Monitor → Mixer** during shared playback. Windows adjusts the selected output's app sessions. Windows may remember their volume. On macOS 14.2 or later, select the default stereo output and bypass EQ. Pick one active process and reduce its slider. Gekka checks for a signal and uses a separate Core Audio tap to play that process at reduced level. This can introduce latency. The mixer does not operate on an exclusively held Mac output.

Lower the device volume before releasing attenuation. Returning to 100%, releasing the app, stopping the stream, changing routes or closing Gekka can restore the original, louder signal. This feature is experimental.

### Library backup

Choose **Settings → Export** to save a local JSON copy of your setups, notes, DAC memories, limits, settings, EQ banks and presets. Keep it private. Choose **Restore** to review the counts before replacing the library. Only restore trusted files up to 4 MB. Bypass EQ and release app mixing first. **Undo restore** brings back the previous library during this run. Device IDs can differ across computers. Review output links and automatic recall before playback.

## Outputs and sample rates

Gekka follows your default output unless you pin another one. Choose Automatic on Live or Return to automatic on Outputs to follow changes again. On supported Macs, plugging headphones into the built-in jack brings up Apple Internal DAC. Speakers have their own settings. The saved headphone association is a preference. The jack cannot identify an analog earphone model.

Open **Outputs → Details** or **Monitor → Signal path**. On macOS you can inspect the apps using the output, mixer format, first hardware stream and supported rates. Pause playback, bypass EQ and leave exclusive mode before choosing **Set rate**. The change affects all apps on that device. Gekka checks the rate again after the request. Devices with continuous ranges offer common rates and endpoints. Windows shows the shared mixer format. Use Windows sound settings to change it.

The mixer, capture and DAC rates can differ. A 32-bit stream can carry music from a 16-bit file. Shared playback may stay at 48 kHz across a playlist. Check your player for track resolution, bitrate and codec. A DAC rate change alone cannot establish lossless or bit-perfect playback.

## System equalizer

Choose the default stereo output in the OS. Use shared playback in your music app. Start at a low level, particularly when bypassing a preset with a negative preamp. Selecting a DAC in Gekka alone does not change playback routing.

1. Open Equalizer (5) → AutoEq. Search for your model and check the measurement source. AFUL Acoustics Performer 5+2 from Super Review and AFUL Performer 7 from ToneDeafMonk cover the same IEM. They are separate measurements. Loading replaces the current bank's draft.
2. Press Enable EQ while music plays. The Mac app first checks for a readable signal for up to 15 seconds. Grant System Audio Recording if requested. If it times out, start playback and retry. EQ starts bypassed unless you have enabled automatic recall.
3. Drag numbered points to adjust frequency and gain. Double-click the chart to add a point. In the table, the numbered key bypasses an individual filter. Select Peak, Low shelf or High shelf, then set frequency, gain and Q. Auto trim estimates preamp compensation from the combined frequency response. It cannot guarantee transient peaks will stay below full scale.
4. Apply sends the current bank. Live edits optionally updates processing during edits. Changing banks and loading presets require Apply. EQ A and B are separate drafts per device. Presets saves named copies. Save setup can attach a snapshot of the draft, recalled from Load setup EQ. Import / export supports text in Equalizer APO parametric format with PK, LSC or HSC and Q.
5. Compare headphones overlays AutoEq smoothed measurements aligned at 1 kHz. The gray trace is the reference model's target. Comparisons across measurement rigs are approximate. The local catalog lists 6,033 recommended results. Six are available offline. Other selections request the model's filters and CSV from the AutoEq repository. Search runs locally. No playback samples are uploaded.

### Undo and redo

Undo restores the previous draft, including deleted bands, preamp changes and replaced curves. A graph drag counts as one edit. Use Command-Z on Mac or Ctrl-Z on Windows. Add Shift to redo. Text fields keep their own shortcuts.

Each output has separate histories for banks A and B, up to 50 edits per bank during this session. To undo a bank copy, switch to the destination bank. Undo and Redo turn off Live edits and leave the current audio unchanged. Press Apply to hear the restored draft when EQ is active. Save a preset to keep a separate version after quitting.

### Automatic recall

Select or create a setup, choose a curve and click **Auto recall**. Gekka stores a copy for that setup, or for the output if no matching setup is selected. Playback on the default shared stereo output triggers recall. A successful Apply or Live edit updates the copy. **Load saved** brings the remembered curve back into the editor. Draft changes alone do not affect automatic playback.

**Bypass** stops processing for the current route. A new output, rate, setup, return from exclusive access or app restart can rearm recall. **Disable auto** forgets the automatic copy and leaves current playback alone. To prepare a supported USB model while disconnected, select its next-connection entry in the setup editor. It binds to the first unambiguous match. No gain, volume or DAC memory is applied automatically.

### Comparing a tuning

With shared EQ active, open **Match A/B**. Choose the two drafts or the applied EQ against flat. Click either side to listen. Done restores the prior EQ on the same route. Comparison leaves the saved banks and recall curve alone.

The estimate integrates filter power at 1,024 log-spaced frequencies from 20 Hz to 20 kHz or just below Nyquist. It includes each side’s protected preamp, then attenuates the louder reference to match the quieter one. No test sound is played. This is a pink-noise reference estimate, not a track-specific loudness measurement. Perceived loudness can still vary.

**Target** shapes the current response with bass, body, presence and air controls. Each nonzero slider uses one of the 20 available bands. Load draft to preview and Apply to listen. Reopening Target adjusts the same offsets until a manual filter edit creates a new baseline. Save a preset to reuse the result.

**Half gains** halves the active draft's filter gains and recalculates preamp with 1 dB of extra margin. Copy the bank first to keep the original. **Flat check** temporarily removes filters at the same preamp setting. Hit **Restore EQ** to return. This reduces volume bias but cannot guarantee equal perceived loudness. Gekka applies additional attenuation when the estimated combined boost exceeds the available headroom. If a correction sounds too strong, a milder curve or no correction can work better for your fit and preferences.

On Mac, a private Core Audio tap excludes Gekka and feeds the default stereo device through the filter engine. Gekka must remain running. Bypass before quitting if you want to check the level without EQ. With a negative preamp, unprocessed playback may be louder. Use the menu bar or Windows tray to open the editor, toggle EQ, step volume, or view Monitor.

On Windows x64, install [Equalizer APO](https://sourceforge.net/projects/equalizerapo/) on the intended playback endpoint in its default folder and complete the driver's setup. Gekka needs write access to the APO config folder. The first Enable EQ can prepare Gekka.txt and offer to back up config.txt before appending an Include directive. Other effects still run. Avoid stacking duplicate EQ. APO FILE SENT means the file was written. It does not verify the driver is active. To unlink, bypass first and remove the Gekka.txt Include line in Configuration Editor. After an abnormal exit, check the file as APO can continue processing.

TIDAL Exclusive Mode and direct hardware playback bypass shared-mode processing. Use shared playback for EQ. On macOS 14.2 and later, Live and Monitor can also analyze an exclusive player when Core Audio provides samples. DAC hardware controls use their own USB connection. The software equalizer never writes EQ to the DAC.

## Playback spectrum

Live and Monitor automatically follow playback activity. Toggle Auto in the display or Automatic analyzer in Settings to opt out. On macOS, an application holding an output stream open can keep monitoring active during silence. Windows checks the endpoint peak meter. With EQ disabled, switching away from Live and Monitor or hiding the window releases analyzer capture. EQ processing stays active separately while enabled. Gekka uses no microphone and saves no audio.

### Exclusive playback on Mac

Leave TIDAL in Exclusive Mode and open Live or Monitor with automatic analysis enabled. Gekka checks which process owns the selected device and opens a private, unmuted tap for that process and output stream only. The analyzer has no playback output. It reconnects when the owner or reported format changes. EQ remains bypassed.

Look for **Player tap** below the meters in Monitor. Its rate describes the analyzer input. **DAC input** shows the separate USB readback where available. A live spectrum confirms that samples are arriving. It cannot prove bit-perfect playback. If a player provides no samples, check system audio recording permission or try shared playback.

The 64 columns show a logarithmic spectrum from 32 Hz to about 16 kHz. Orange pixels mark falling peaks. The analyzer uses the first stereo pair (or mono), a Hann window and a 4096-point FFT. At high sample rates, several bass columns can share one frequency bin. The display is relative to digital level, not calibrated sound pressure.

- macOS 14.2 or later uses a Core Audio tap on the first output stream. Allow system audio recording if prompted. If access was denied, check System Settings → Privacy & Security → Screen & System Audio Recording, then reopen Gekka.
- Windows uses shared WASAPI loopback. Stop the spectrum before switching to exclusive playback. If TIDAL has exclusive control, use shared mode to visualize audio.
- NO SIGNAL means silent or missing samples. UNAVAILABLE means the capture session could not run. Check the selected output, permissions and playback mode. Exclusive or protected playback may be inaccessible even when USB hardware readback works.
- The screenshots use simulated hardware and test signals.

## Listening

- On macOS, automatic selection prefers a supported DAC held exclusively by a player, then the default output. Outputs → Pin keeps one device selected, including on Windows. Return to automatic clears the pin. Pinning doesn't redirect audio.
- DAC input is the device's PCM or DSD rate indication, which can persist during pauses. OS format describes the system stream and does not prove the track's bit depth or bit-perfect playback.
- Live polls volume and rate on supported DACs at a target interval of 160, 320 or 1000 ms while visible. Actual timing depends on USB and OS scheduling. Use rescan for other external setting changes. Gekka reads back hardware writes.
- Compare filters lets you audition two choices. Restore returns to the filter in use when the dialog opened. Done leaves the current choice active. Click the balance value to center it.
- Settings includes motion, automatic setup selection and a per-output volume limit. This only limits increases requested through Gekka. It does not lower existing levels, restrict physical buttons, cap gain, or guarantee listening safety.
- Save setup links an output to an optional pair of earphones and notes. Select Add earphones in the list to create an entry inline. Analog plugs don't send model IDs. Use New setup for multiple pairs and the quick selector to switch. Selecting a setup never writes hardware settings. If the OS assigns a new endpoint ID, edit the profile and relink it.

## DAC memories and limits

- On a supported DAC, save a setup and check Store current DAC settings. To add settings to an existing setup, use Store DAC. Memories contain the supported filter, amplifier, dynamic range, balance and gain settings. They never write volume.
- Review changes shows the current and saved values. High gain requires acknowledgment. Gekka verifies settings sequentially, with gain last. A failed readback stops the sequence. Changes already applied may remain. Rescan before continuing. DAC memory → Undo recall previews the most recent restore point for the current output during this launch.
- A setup limit only restricts increases through Gekka. The lower of the setup and output limits applies. System percentages and DAC steps are separate. Changing the linked output removes incompatible memories and limits.
- Search Library with Command-F or Ctrl-F. Pin & select changes which device Gekka controls while leaving the playback route alone.

## Blind comparison

Choose Compare filters, assign two distinct filters, then choose Blind test. Play A, B and X switch the filter during playback from your player. X randomly matches A or B. Guess after listening to X. End & restore requests the original filter and checks readback. If the output disconnects or the app quits, restoration cannot be guaranteed. Hardware switching sounds may give clues.

## Signal monitor

The history uses fresh FFT levels for each time slice. Switch the floor from −54 to −78 dB to reveal quieter details. Hold and hover to inspect the approximate time, band center and level. The capture strip shows sample rate, peak relative to RMS and remaining sample peak headroom. These readings reflect sampled frames and can miss peaks between them.

Monitor shows the system stream and any available DAC readback. Automatic analysis supplies sampled peak, maximum, RMS and stereo correlation readings with a 30-second frequency history. Peak values come from sampled PCM windows and can miss short transients. Hold freezes readings and history across pauses on the same stream. Select Resume to follow playback again. Changing outputs, formats or exclusive players clears the held view. The separate output log keeps the latest 40 output or format changes in memory. No analyzer measurements persist after quitting.

## Compatibility

The original Luna, Luna AT and Space use a ComTrue EP0 adapter. The desktop driver checks the USB name and vendor, refuses ambiguous matches and validates replies. See NOTICE.md. Other devices use generic OS controls unless a compatible adapter is added.

Verified on macOS with a TANCHJIM-LUNA AT firmware 7 (2fc6:f0f0). Each change was independently read back and restored before testing the next one.

| Control | Initial | Test | Restored |
|---|---|---|---|
| Volume | 51 | 50 | 51 |
| Digital filter | Slow PC | Non-OS | Slow PC |
| Balance | Center | R 1 dB | Center |
| Dynamic range | Off | On | Off |
| Amplifier | Class AB | Class H | Class AB |
| Gain | High | Low | High |

With TIDAL Exclusive Mode enabled and speakers marked as default, Gekka selected the exclusive DAC, read PCM 96 kHz and reflected a physical volume change from 51 to 49. A separate read-only TIDALPlayer test on macOS verified live spectrum data and history updates at 44.1 kHz with the Luna AT still held exclusively and EQ off. Other firmware, other models and Windows remain unverified.

## Build

macOS requires Swift, Apple command line tools, Git and the system Perl runtime. The first build fetches MediaRemote Adapter v0.9.1 into the local build cache and checks its revision. Run ./build.sh and open Gekka.app. It is signed locally for development. Gekka.app/Contents/MacOS/Gekka --scan lists Core Audio outputs. Settings are stored in UserDefaults under local.gekka.desktop.

Windows 10 version 2004 or later uses .NET 8, NAudio and WebView2. For the optional WinUSB bridge run windows\\publish.cmd in an x64 Native Tools Command Prompt with Visual Studio C++ and Windows SDK. For system controls only run dotnet publish windows/Gekka.csproj -c Release -r win-x64 --self-contained true -o dist. Keep the dist folder together. The library is under %LOCALAPPDATA%\\Gekka. WinUSB requires a compatible existing driver. A normal audio driver may not expose USB control transfers. Do not replace the audio driver.

## Verification

With Chrome, Node and Playwright available, after building run `node scripts/screenshots.cjs` for the listening, route, EQ and UI suites. On Mac run clang -O2 tests/filter.c mac/Filter.c -o .build/filter && .build/filter for stereo processing tests. This uses simulated hardware. For the fake USB transport run clang -Idriver tests/protocol.c -o .build/test && .build/test. To monitor the physical Luna AT read-only on macOS run clang -Idriver mac/USB.c tests/watch.c -framework IOKit -framework CoreFoundation -o .build/watch && .build/watch with Gekka closed.

## Interface
Use 1–5 for Live, Outputs, Library, Monitor and Equalizer, and comma for Settings. Drag the volume knob vertically, or focus it and use the arrow keys. Limit opens the app’s per-output volume cap. Gekka uses one interface. Saved styles are ignored when opening an older library.

Click the analyzer name to cycle Spectrum, Stereo and Waveform. Stereo shows the two sample peaks in dBFS with a falling indicator. Waveform displays an overview of the most recent 40 ms or one buffer, whichever is shorter. Changing the view leaves capture and playback settings alone. For outputs without dedicated hardware controls, Deck also provides separate display keys and an output selector. Selecting an output pins monitoring until you click Automatic.

On supported Mac trackpads, Settings → Trackpad haptics enables brief feedback for volume steps and drags, centered balance and confirmed changes. Automatic USB updates are silent. Windows has no haptic bridge.

Deck uses bilingual labels and rotating wireframe globes. Settings → Motion and the OS reduced-motion preference stop the rotating globes. Settings → Film grain toggles static texture independently. Motion pauses when the Live view is hidden. These effects leave device readings, volume and playback untouched.

## Screenshots

These views use simulated devices and test signals.

### Level matching

![Estimated attenuation for each EQ bank](Match.png)

### Signal path

![Mac headphone output with the selectable hardware sample rates](SignalPath.png)

### Signal monitor

The history uses fresh FFT levels for each time slice. Switch the floor from −54 to −78 dB to reveal quieter details. Hold and hover to inspect the approximate time, band center and level. The capture strip shows sample rate, peak relative to RMS and remaining sample peak headroom. These readings reflect sampled frames and can miss peaks between them.

![Output format and signal monitor](Monitor.png)

### Headphone comparison

![Two headphone measurements compared in the equalizer](Comparison.png)

### Saved settings

![Reviewing saved DAC settings](Memory.png)
