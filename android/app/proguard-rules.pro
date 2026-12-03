# Shreeji Complex Finance — ProGuard / R8 Hardening Rules (EHEv1-eBook M8/M9/M10)

-keep class com.shreejicomplex.finance.plugin.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keep class com.getcapacitor.** { *; }
-keep class com.shreejicomplex.finance.MainActivity { *; }

-keep class androidx.biometric.** { *; }
-keep class androidx.fragment.** { *; }

-keepnames class kotlinx.coroutines.internal.MainDispatcherFactory {}
-keepnames class kotlinx.coroutines.CoroutineExceptionHandler {}
-keepclassmembers class kotlinx.coroutines.** {
    volatile <fields>;
}
-dontwarn kotlinx.coroutines.**

# Strip verbose and debug logs in release APK (prevents logcat leakage)
-assumenosideeffects class android.util.Log {
    public static int d(...);
    public static int v(...);
    public static int i(...);
}

-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
-dontwarn com.google.android.gms.**
-dontwarn org.apache.**
