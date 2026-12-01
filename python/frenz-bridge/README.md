# FRENZ hybrid sidecar

The SDK owns the single Bluetooth connection and continues computing its models.
A process-local, SDK-version-checked notification tap copies EEG bytes before
forwarding the original callback arguments unchanged. It does not patch the SDK
files, change model inputs, or establish a second connection. A valid Earable
product key is still required for this hybrid mode.

Selecting EEG in Bridge includes two separately named streams:

- `_EEG_bluetooth`: original packet data, before SDK windowing, at a nominal
  125 samples/second. Six raw signed 24-bit ADC channels; no claimed electrode
  names or microvolt conversion.
- `_EEG_raw`: the existing seven-column SDK-processed comparison stream. Its
  historical name is retained, but XML identifies it as processed comparison
  data rather than original packets.

## SDK version

The sidecar runs frenztoolkit 0.3.3, and only that version: `pyproject.toml` pins it and the packet tap refuses
any other (`SDK_VERSION` in `frenz_bluetooth.py`). Since 0.3.3 was published, the SDK's own start-up check
refuses to run 0.3.2 and asks for the upgrade, so sidecars built with 0.3.2 no longer connect.

frenztoolkit 0.3.2 sometimes appended the previous one-second block a second time to the raw store behind
`_EEG_raw`, `_IMU_raw` and `_PPG_raw` and omitted the following second (3 and 10 times in two 68-second
recordings on November 17, 2026). Earable fixed this in 0.3.3. A 294-second recording from FRENZI85 on
December 1, 2026 had no repeated block, backward step or skipped second in any of the three streams, and
4,111 consecutive Bluetooth packets. Recordings made with 0.3.2 can still contain the repeats; the stream
metadata field `sdk_version` says which SDK produced a recording.

The sidecar publishes the SDK rows unchanged and never deduplicates them. A backward timestamp step in any
recorded stream is still counted as `backward_steps` in the end report and logged as a warning.

`_focus` remains the unmodified SDK score history. Equal consecutive scores are
separate observations and are never deduplicated by value or timestamp.

## Raw EEG schema

`_EEG_bluetooth` contains 13 float64 columns, each lossless for the corresponding
wire integer. Order: original whole-second timestamp; six signed ADC values;
session-local packet index; 8-bit packet sequence; row index within the packet;
sample flags; packet trailer; host LSL callback-arrival time. Nine rows reconstruct
the complete 178-byte packet, including its fixed channel-count byte (six).

LSL timestamps equal the callback-arrival time, shared by all nine packet rows.
They are **not** calibrated sample acquisition times. The nominal rate, packet
order and coarse device clock remain available for later explicit reconstruction.
Sequence discontinuities and backwards device seconds are reported, not fixed
or silently removed. A new connection starts a new packet-index session.

Focus timestamps record the first Bridge observation of each SDK history row.
The SDK does not expose the model's input-window timing; this implementation does
not establish whether its internal buffers affect model accuracy.

## Failure and shutdown

Desktop launches on macOS normally inherit a 256-file/socket soft limit, which
can be exhausted by the full set of LSL outlets. Before initializing the SDK,
the sidecar raises only its own soft limit to 1024 (preserving a higher limit and
never changing the hard or system limit). An insufficient hard limit or denied
adjustment produces an explicit error. The desktop startup test must start with
the GUI limit; a successful terminal test alone does not cover this condition.

An explicit new Connect attempt reaps a failed child still shutting down before
starting a new one. It never replaces an actively connecting/streaming child.
SDK shutdown is not called when startup never reached the Bluetooth-start stage.

The callback only copies bytes into a bounded queue; Rust's existing LSL recorder
provides SQLite durability downstream. An unsupported layout, queue overflow or
unsupported SDK version fails explicitly. The tap supports frenztoolkit 0.3.3
and the observed FRENZI85 layout; a matching packet length alone is not a firmware
compatibility certification. Stopping freezes capture and drains accepted packets.
Packets still in memory can be lost if the process is killed: no claim of zero
loss before the SQLite commit is made.

## Verification

Run `python -m unittest discover -s tests -v` from this directory with NumPy
installed. `build-pyapp.sh` includes all four sidecar modules in the wheel and
packages the runtime; the wheel version changes when deployed code changes.

November 7, 2026 local live check: 14,877 SQLite EEG rows reconstructed 1,653
consecutive packet payloads exactly, with six counter wraps and zero sequence
gaps. All 57 focus values matched the independent SDK history, including four
identical consecutive values. Both SQLite integrity checks passed; SDK shutdown
exited normally. This was a two-minute local recording, not a new cloud-upload
test, calibrated timing test, or unattended endurance guarantee.
