## Protocol reference

Gekka's independent desktop implementation uses the USB transfer formats, command numbers and level mapping described by [suprcharg3d/dongleCTRL](https://github.com/suprcharg3d/dongleCTRL/tree/f2c5063d97884b4085499429c6c865678329c390), specifically ComtrueEp0Protocol.kt and dac_catalog.json. The reference project is GPL-3.0. No Android app, Kotlin runtime, external artwork or firmware is bundled. The additional USB ID 2fc6:f0f0 was observed with the TANCHJIM-LUNA AT on macOS.

## Typography

[Doto](https://github.com/google/fonts/tree/main/ofl/doto) and [DM Sans](https://github.com/google/fonts/tree/main/ofl/dmsans) are bundled for offline use. Each font directory under web/fonts contains its SIL Open Font License and copyright notice.

[Pixelify Sans](https://github.com/google/fonts/tree/main/ofl/pixelifysans) is bundled with its SIL Open Font License in web/fonts/pixel/OFL.txt.

## AutoEq and DSP

The catalog and included filter and frequency-response data come from [AutoEq recommended results](https://github.com/jaakkopasanen/AutoEq/tree/master/results). The [upstream MIT notice](web/AutoEq-LICENSE.txt) is included. Measurement credits are Super Review for AFUL Acoustics Performer 5+2, Performer 5 and Performer 8, ToneDeafMonk for AFUL Performer 7 and oratory1990 for Moondrop Aria and Sennheiser HD 600. Gekka independently implements the transfer functions described by the [W3C Audio EQ Cookbook](https://www.w3.org/TR/audio-eq-cookbook/).

The Windows package uses NAudio and Microsoft's WebView2 SDK. Equalizer APO is an external installation.

## Now Playing

The macOS build includes [MediaRemote Adapter v0.9.1](https://github.com/ungive/mediaremote-adapter/tree/ca788dc4375c50433e64c7891a8002eda2018a3d), copyright 2025 Jonas van den Berg and contributors, under the [BSD 3-Clause License](https://github.com/ungive/mediaremote-adapter/blob/ca788dc4375c50433e64c7891a8002eda2018a3d/LICENSE). The build includes the license in Resources/MediaRemote-LICENSE.txt. The adapter uses Apple's private MediaRemote interface.
