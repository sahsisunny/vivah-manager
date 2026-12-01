const { withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const KOTLIN_MODULE = `package com.vivahmanager.app

import android.content.Context
import android.content.pm.PackageManager
import android.telephony.SmsManager
import android.telephony.TelephonyManager
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class DirectSmsModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "DirectSmsModule"

  @ReactMethod
  fun hasTelephonyHardware(promise: Promise) {
    try {
      val pm = reactApplicationContext.packageManager
      val hasTelephony = pm.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)
      val tm = reactApplicationContext.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
      val hasPhoneRadio = tm != null && tm.phoneType != TelephonyManager.PHONE_TYPE_NONE
      promise.resolve(hasTelephony && hasPhoneRadio)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun sendDirectSms(phone: String, body: String, promise: Promise) {
    try {
      val smsManager = SmsManager.getDefault()
      val parts = smsManager.divideMessage(body)
      if (parts.size > 1) {
        smsManager.sendMultipartTextMessage(phone, null, parts, null, null)
      } else {
        smsManager.sendTextMessage(phone, null, body, null, null)
      }
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("SMS_SEND_ERROR", e.message, e)
    }
  }
}
`;

const KOTLIN_PACKAGE = `package com.vivahmanager.app

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class DirectSmsPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(DirectSmsModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;

/**
 * Expo config plugin that adds a native Android SmsManager module (DirectSmsModule)
 * during Continuous Native Generation (`expo prebuild` / `eas build`).
 */
module.exports = function withDirectSms(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const pkgDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app/src/main/java/com/vivahmanager/app'
      );
      fs.mkdirSync(pkgDir, { recursive: true });
      fs.writeFileSync(path.join(pkgDir, 'DirectSmsModule.kt'), KOTLIN_MODULE);
      fs.writeFileSync(path.join(pkgDir, 'DirectSmsPackage.kt'), KOTLIN_PACKAGE);

      const mainAppPath = path.join(pkgDir, 'MainApplication.kt');
      if (fs.existsSync(mainAppPath)) {
        let content = fs.readFileSync(mainAppPath, 'utf8');
        if (!content.includes('DirectSmsPackage()')) {
          content = content.replace(
            'PackageList(this).packages.apply {',
            'PackageList(this).packages.apply {\n              add(DirectSmsPackage())'
          );
          fs.writeFileSync(mainAppPath, content);
        }
      }
      return modConfig;
    },
  ]);
};

