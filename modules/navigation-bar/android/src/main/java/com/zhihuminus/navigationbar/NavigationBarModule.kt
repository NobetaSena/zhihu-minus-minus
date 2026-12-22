package com.zhihuminus.navigationbar

import android.graphics.Color
import android.os.Build
import androidx.core.view.WindowInsetsControllerCompat
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class NavigationBarModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ZhihuNavigationBar")

    // React Native picks the button bar's appearance once, when the window is
    // created. The activity survives a theme change, so it has to be told.
    AsyncFunction("setDark") { dark: Boolean ->
      appContext.currentActivity?.window?.let { window ->
        WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightNavigationBars = !dark
        if (Build.VERSION.SDK_INT in Build.VERSION_CODES.O until Build.VERSION_CODES.Q) {
          // The same colors as React Native. Later versions draw their own scrim.
          @Suppress("DEPRECATION")
          window.navigationBarColor =
            if (dark) Color.argb(0x80, 0x1b, 0x1b, 0x1b) else Color.argb(0xe6, 0xff, 0xff, 0xff)
        }
      }
      Unit
    }.runOnQueue(Queues.MAIN)
  }
}
