const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const KOTLIN_BT_MODULE = `package com.vivahmanager.app

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothServerSocket
import android.bluetooth.BluetoothSocket
import android.content.Context
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.util.UUID
import java.util.concurrent.Executors

class BluetoothSyncModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val serviceName = "VivahManagerSync"
  private val serviceUuid: UUID = UUID.fromString("8b4c2d10-5c3a-4f1a-9a0b-123456789abc")
  private val executor = Executors.newCachedThreadPool()
  @Volatile private var serverSocket: BluetoothServerSocket? = null

  override fun getName(): String = "BluetoothSyncModule"

  private fun getAdapter(): BluetoothAdapter? {
    val manager = reactApplicationContext.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
    return manager?.adapter
  }

  @ReactMethod
  fun hasBluetoothHardware(promise: Promise) {
    promise.resolve(getAdapter() != null)
  }

  @SuppressLint("MissingPermission")
  @ReactMethod
  fun isBluetoothEnabled(promise: Promise) {
    val adapter = getAdapter()
    promise.resolve(adapter != null && adapter.isEnabled)
  }

  @SuppressLint("MissingPermission")
  @ReactMethod
  fun getPairedDevices(promise: Promise) {
    try {
      val adapter = getAdapter()
      if (adapter == null || !adapter.isEnabled) {
        promise.reject("BT_DISABLED", "Bluetooth is disabled or unavailable")
        return
      }
      val list = Arguments.createArray()
      val bonded: Set<BluetoothDevice> = adapter.bondedDevices ?: emptySet()
      for (device in bonded) {
        val map = Arguments.createMap()
        map.putString("name", device.name ?: "Unknown Device")
        map.putString("address", device.address)
        list.pushMap(map)
      }
      promise.resolve(list)
    } catch (e: Exception) {
      promise.reject("BT_PAIRED_ERR", e.message, e)
    }
  }

  @SuppressLint("MissingPermission")
  @ReactMethod
  fun listenForSync(promise: Promise) {
    executor.execute {
      var socket: BluetoothSocket? = null
      try {
        val adapter = getAdapter()
        if (adapter == null || !adapter.isEnabled) {
          promise.reject("BT_DISABLED", "Bluetooth is disabled")
          return@execute
        }
        serverSocket?.close()
        val srv = adapter.listenUsingRfcommWithServiceRecord(serviceName, serviceUuid)
        serverSocket = srv
        socket = srv.accept(120_000) // 2 min timeout
        srv.close()
        serverSocket = null

        val input = DataInputStream(BufferedInputStream(socket.inputStream))
        val len = input.readInt()
        if (len <= 0 || len > 50_000_000) {
          promise.reject("BT_INVALID_PAYLOAD", "Invalid sync payload size")
          return@execute
        }
        val bytes = ByteArray(len)
        input.readFully(bytes)
        val ack = DataOutputStream(BufferedOutputStream(socket.outputStream))
        ack.writeUTF("OK")
        ack.flush()
        promise.resolve(String(bytes, Charsets.UTF_8))
      } catch (e: Exception) {
        promise.reject("BT_LISTEN_ERR", e.message ?: "Bluetooth receive failed", e)
      } finally {
        try { socket?.close() } catch (_: Exception) {}
      }
    }
  }

  @ReactMethod
  fun stopListening(promise: Promise) {
    try {
      serverSocket?.close()
      serverSocket = null
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @SuppressLint("MissingPermission")
  @ReactMethod
  fun sendSyncPayload(address: String, payload: String, promise: Promise) {
    executor.execute {
      var socket: BluetoothSocket? = null
      try {
        val adapter = getAdapter()
        if (adapter == null || !adapter.isEnabled) {
          promise.reject("BT_DISABLED", "Bluetooth is disabled")
          return@execute
        }
        if (adapter.isDiscovering) adapter.cancelDiscovery()
        val device = adapter.getRemoteDevice(address)
        socket = device.createRfcommSocketToServiceRecord(serviceUuid)
        socket.connect()

        val bytes = payload.toByteArray(Charsets.UTF_8)
        val out = DataOutputStream(BufferedOutputStream(socket.outputStream))
        out.writeInt(bytes.size)
        out.write(bytes)
        out.flush()

        val input = DataInputStream(BufferedInputStream(socket.inputStream))
        val reply = input.readUTF()
        promise.resolve(reply == "OK")
      } catch (e: Exception) {
        promise.reject("BT_SEND_ERR", e.message ?: "Bluetooth send failed", e)
      } finally {
        try { socket?.close() } catch (_: Exception) {}
      }
    }
  }
}
`;

const KOTLIN_BT_PACKAGE = `package com.vivahmanager.app

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class BluetoothSyncPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(BluetoothSyncModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;

module.exports = function withBluetoothSync(config) {
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    const perms = manifest['uses-permission'] || [];
    const needed = [
      { name: 'android.permission.BLUETOOTH', maxSdkVersion: '30' },
      { name: 'android.permission.BLUETOOTH_ADMIN', maxSdkVersion: '30' },
      { name: 'android.permission.BLUETOOTH_CONNECT' },
      { name: 'android.permission.BLUETOOTH_SCAN' },
    ];
    for (const p of needed) {
      const existing = perms.find((item) => item.$['android:name'] === p.name);
      if (!existing) {
        const attrs = { 'android:name': p.name };
        if (p.maxSdkVersion) attrs['android:maxSdkVersion'] = p.maxSdkVersion;
        perms.push({ $: attrs });
      } else if (p.maxSdkVersion && !existing.$['android:maxSdkVersion']) {
        existing.$['android:maxSdkVersion'] = p.maxSdkVersion;
      }
    }
    manifest['uses-permission'] = perms;
    return mod;
  });

  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const pkgDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app/src/main/java/com/vivahmanager/app'
      );
      fs.mkdirSync(pkgDir, { recursive: true });
      fs.writeFileSync(path.join(pkgDir, 'BluetoothSyncModule.kt'), KOTLIN_BT_MODULE);
      fs.writeFileSync(path.join(pkgDir, 'BluetoothSyncPackage.kt'), KOTLIN_BT_PACKAGE);

      const mainAppPath = path.join(pkgDir, 'MainApplication.kt');
      if (fs.existsSync(mainAppPath)) {
        let content = fs.readFileSync(mainAppPath, 'utf8');
        if (!content.includes('BluetoothSyncPackage()')) {
          content = content.replace(
            'PackageList(this).packages.apply {',
            'PackageList(this).packages.apply {\n              add(BluetoothSyncPackage())'
          );
          fs.writeFileSync(mainAppPath, content);
        }
      }
      return modConfig;
    },
  ]);
};

