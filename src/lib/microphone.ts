export interface AudioInputDevice {
  deviceId: string;
  label: string;
}

const PREFERRED_MICROPHONE_LABEL = /麦克风阵列.*Realtek\(R\) Audio/i;

export function choosePreferredMicrophone(
  devices: AudioInputDevice[],
) {
  return (
    devices.find((device) =>
      PREFERRED_MICROPHONE_LABEL.test(device.label),
    ) ?? devices[0]
  );
}
