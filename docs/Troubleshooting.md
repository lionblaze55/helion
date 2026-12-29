# Troubleshooting

## The game stutters

It lowers its own resolution until it keeps up, which can take a few seconds the first time. If it is still not smooth, set **Graphics** to
Low in Settings. **Show frame rate** tells you what it is doing.

If the phone gets warm, set **Frame rate** to 60.

## No sound in a browser

Browsers only allow sound after the first tap or key press. On an iPhone, also check the silent switch.

## I can't join a room

- Codes are five letters, with no vowels.
- Both players need the same version.
- Some work, school and mobile networks block direct connections. Try another network, or play on the same Wi-Fi with
  [LAN](Multiplayer.md#lan).

## The phone hosting a LAN game isn't in the list

- Both have to be on the same Wi-Fi. Guest networks often keep devices apart, and a hotspot on one of the phones gets around that.
- Type the address shown on the host's screen instead.

## The update doesn't install

Android has to allow Helion to install apps. It asks the first time. If you said no, look for **Install unknown apps** in Android's
settings. You can always download the APK from the [download page](https://joshfaber.com/helion/download.html) and install it by hand. It keeps
your progress.

If Android says the app conflicts with an existing one, the installed copy was signed with another key, for example one you built
yourself. Export a backup, uninstall it and install the release.

## An imported file is refused

It is not a Helion file, or it was made by a newer version. If you copied it as text, make sure the whole text came along, from the first `{` to
the last `}`.

## Something else

[Open an issue](https://github.com/lionblaze55/helion/issues) and say which version you have. It is at the bottom of Settings.
