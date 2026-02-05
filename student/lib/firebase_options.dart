import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart'
    show defaultTargetPlatform, kIsWeb, TargetPlatform;

class DefaultFirebaseOptions {
  static FirebaseOptions get currentPlatform {
    if (kIsWeb) {
      return web;
    }
    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        return android;
      case TargetPlatform.iOS:
        return ios;
      case TargetPlatform.macOS:
        return macos;
      case TargetPlatform.windows:
        return windows;
      case TargetPlatform.linux:
        return linux;
      default:
        throw UnsupportedError(
          'DefaultFirebaseOptions are not supported for this platform.',
        );
    }
  }

  static const FirebaseOptions web = FirebaseOptions(
    apiKey: 'AIzaSyA6WeuzikZuLKvDNjFAFQmwyNhTO8Gg5IQ',
    appId: '1:89609436879:web:9d858381b4eb74187ec1ba',
    messagingSenderId: '89609436879',
    projectId: 'saad-nomani-academy',
    authDomain: 'saad-nomani-academy.firebaseapp.com',
    storageBucket: 'saad-nomani-academy.firebasestorage.app',
    measurementId: 'G-EXAMPLE',
  );

  static const FirebaseOptions android = FirebaseOptions(
    apiKey: 'AIzaSyA6WeuzikZuLKvDNjFAFQmwyNhTO8Gg5IQ',
    appId: '1:89609436879:android:5d38b48acdb35e917ec1ba',
    messagingSenderId: '89609436879',
    projectId: 'saad-nomani-academy',
    storageBucket: 'saad-nomani-academy.firebasestorage.app',
  );

  static const FirebaseOptions ios = FirebaseOptions(
    apiKey: 'AIzaSyA6WeuzikZuLKvDNjFAFQmwyNhTO8Gg5IQ',
    appId: '1:89609436879:ios:5d38b48acdb35e917ec1ba',
    messagingSenderId: '89609436879',
    projectId: 'saad-nomani-academy',
    storageBucket: 'saad-nomani-academy.firebasestorage.app',
    iosBundleId: 'com.tarteelequran.student',
  );

  static const FirebaseOptions macos = ios;
  static const FirebaseOptions windows = android;
  static const FirebaseOptions linux = android;
}
