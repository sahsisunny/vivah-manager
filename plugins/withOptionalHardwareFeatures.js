const { withAndroidManifest } = require('expo/config-plugins');

const OPTIONAL_FEATURES = [
  'android.hardware.telephony',
  'android.hardware.bluetooth',
  'android.hardware.bluetooth_le',
  'android.hardware.camera',
  'android.hardware.camera.autofocus',
  'android.hardware.microphone',
];

/**
 * Marks hardware features implied by permissions (SMS, Bluetooth, Camera, Audio)
 * as `android:required="false"` so Wi-Fi-only Android tablets and devices lacking
 * telephony/SIM hardware can install the APK without `INSTALL_FAILED_MISSING_FEATURE`.
 */
module.exports = function withOptionalHardwareFeatures(config) {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    const features = manifest['uses-feature'] || [];

    for (const name of OPTIONAL_FEATURES) {
      const existing = features.find((item) => item.$?.['android:name'] === name);
      if (existing) {
        existing.$['android:required'] = 'false';
      } else {
        features.push({
          $: {
            'android:name': name,
            'android:required': 'false',
          },
        });
      }
    }

    manifest['uses-feature'] = features;
    return mod;
  });
};
