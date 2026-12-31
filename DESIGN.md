# Gekka Deck

The physical reference is the silver faceplate of a Japanese integrated amplifier. The volume scale follows the range reported by Gekka. The needle, numeric display and segmented strip all read from the same value. Amber indicators show which keys are engaged. The green display groups all changing information behind one bezel.

## Reference review

- [Frontpanel](https://dulandev.github.io/frontpanel/) informed the separation between molded keys, bezels and illuminated displays. The caps here are matte, with shallow travel and an inset indicator.
- [audiocn LCD Meter](https://www.audiocn.dev/docs/components/lcd-meter) pairs a segmented display with a printed scale. [EQ Switch](https://github.com/matejarh/EQ-Switch) separates stereo levels from spectrum analysis. Gekka offers these views on the same display.
- [Orthoplay](https://teenage.engineering/products/orthoplay) gives the main volume control visual priority. [Cutoff Audio UI](https://github.com/cutoff/audio-ui) and [NexusUI](https://nexus-js.github.io/ui/) provided control references for the dial and slider. Gekka keeps its vertical drag, keyboard steps and native hardware readback.
- [Webamp](https://github.com/captbaritone/webamp) shows how much information can fit in a small audio application. The type and window keys use some of that density while the lower panel leaves room for fingers and labels.
- [scificn](https://github.com/baxy5/scificn-ui) and [Imetomi](https://github.com/Imetomi/retro-futuristic-ui-design) explore terminal frames and phosphor effects. The new design confines the glow to the readout and uses one consistent panel across all views.

The interface uses original CSS, SVG geometry and canvas rendering. No third-party template source, screenshots or generated illustrations are bundled.

## Equalizer

[SoundSource](https://www.rogueamoeba.com/support/manuals/soundsource/?page=built-in-effects) informed the separation between system processing and device settings. [FabFilter's Spectrum Grab](https://www.fabfilter.com/help/pro-q/using/spectrumgrab) informed direct manipulation on the frequency plot. The graph in Gekka plots the filter transfer function or reference measurements. Live and Monitor show sampled playback separately.
