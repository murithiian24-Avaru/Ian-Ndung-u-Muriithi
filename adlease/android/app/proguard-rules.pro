# Flutter embedding: release builds must keep the engine's entry points or R8
# strips them and the app crashes on launch.
-keep class io.flutter.app.** { *; }
-keep class io.flutter.plugin.** { *; }
-keep class io.flutter.util.** { *; }
-keep class io.flutter.view.** { *; }
-keep class io.flutter.** { *; }
-keep class io.flutter.plugins.** { *; }
-keep class com.avaru.adlease.** { *; }

# Firebase / Play Services ship their own consumer rules; only silence known
# safe warnings here.
-dontwarn io.flutter.embedding.**
-dontwarn com.google.**
