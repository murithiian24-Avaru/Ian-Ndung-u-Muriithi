import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:adlease/config/firebase_config.dart';
import 'package:adlease/models/user_model.dart';
import 'package:adlease/services/identity_service.dart';

/// Firebase-backed identity service: Firebase Authentication for sign-in and
/// sessions, the `initializeUserProfile` callable for server-controlled
/// profile creation, and Firestore for rule-constrained profile updates.
///
/// There is deliberately no local credential storage: passwords are never
/// hashed or stored by this app, sessions are managed by Firebase Auth, and
/// fields a client must not control (status, verification, balances) can only
/// ever be written by the backend.
class FirebaseIdentityService implements IdentityService {
  FirebaseIdentityService({
    FirebaseAuth? auth,
    FirebaseFunctions? functions,
    FirebaseFirestore? firestore,
  }) : _auth = auth ?? FirebaseAuth.instance,
       _functions = functions ?? AdLeaseFirebase.functions,
       _firestore = firestore ?? FirebaseFirestore.instance;

  final FirebaseAuth _auth;
  final FirebaseFunctions _functions;
  final FirebaseFirestore _firestore;

  User get _requireUser {
    final user = _auth.currentUser;
    if (user == null) {
      throw StateError('No active session.');
    }
    return user;
  }

  DocumentReference<Map<String, dynamic>> _profileRef(String uid) =>
      _firestore.collection('users').doc(uid);

  UserModel _toUserModel(User fbUser, Map<String, dynamic>? profile) {
    return UserModel(
      uid: fbUser.uid,
      email: fbUser.email ?? '',
      fullName: (profile?['fullName'] as String?) ?? fbUser.displayName ?? '',
      phoneNumber: (profile?['phoneNumber'] as String?) ?? '',
      country: (profile?['country'] as String?) ?? '',
      referralCode: '',
      createdAt: fbUser.metadata.creationTime ?? DateTime.now(),
      lastLoginAt: fbUser.metadata.lastSignInTime ?? DateTime.now(),
      isVerified: fbUser.emailVerified,
      isActive: profile?['status'] == 'active',
      accountStatus: (profile?['status'] as String?) ?? 'pending',
      verificationStatus:
          (profile?['verificationStatus'] as String?) ?? 'not_started',
    );
  }

  Future<Map<String, dynamic>?> _readProfile(String uid) async {
    try {
      final doc = await _profileRef(uid).get();
      return doc.exists ? doc.data() : null;
    } on FirebaseException {
      // The rules deny reads that are not the user's own document; any other
      // failure means "no usable profile", never a silently fabricated one.
      return null;
    }
  }

  String _authMessage(FirebaseAuthException e) {
    switch (e.code) {
      case 'user-not-found':
      case 'wrong-password':
      case 'invalid-credential':
      case 'invalid-email':
        return 'Invalid email or password.';
      case 'user-disabled':
        return 'This account has been disabled. Please contact support.';
      case 'email-already-in-use':
        return 'An account with this email already exists.';
      case 'weak-password':
        return 'Password is too weak. Choose a stronger password.';
      case 'network-request-failed':
        return 'Network error. Check your connection and try again.';
      case 'too-many-requests':
        return 'Too many attempts. Please try again later.';
      case 'operation-not-allowed':
        return 'Email/password sign-in is not enabled. Please contact support.';
      default:
        return 'Authentication failed. Please try again.';
    }
  }

  String _functionsMessage(FirebaseFunctionsException e) {
    switch (e.code) {
      case 'unauthenticated':
        return 'Your session is no longer valid. Please sign in again.';
      case 'permission-denied':
        return 'This account cannot use customer services.';
      case 'failed-precondition':
      case 'invalid-argument':
        return e.message ?? 'The profile could not be completed.';
      case 'resource-exhausted':
        return 'Too many requests. Please try again later.';
      default:
        return 'The service is unavailable right now. Please try again.';
    }
  }

  @override
  Future<UserModel?> currentUser() async {
    final user = _auth.currentUser;
    if (user == null) return null;
    try {
      // A reload rejects accounts disabled or deleted on the server, so a
      // cached client record can never keep a revoked session alive.
      await user.reload();
    } on FirebaseAuthException {
      await _auth.signOut();
      return null;
    }
    final fresh = _auth.currentUser;
    if (fresh == null) return null;
    return _toUserModel(fresh, await _readProfile(fresh.uid));
  }

  @override
  Future<UserModel> register({
    required String email,
    required String password,
    required String fullName,
    required String phoneNumber,
    required String country,
  }) async {
    try {
      final credential = await _auth.createUserWithEmailAndPassword(
        email: email,
        password: password,
      );
      final user = credential.user!;
      await user.updateDisplayName(fullName);
      await user.sendEmailVerification();
      return _toUserModel(user, null);
    } on FirebaseAuthException catch (e) {
      throw Exception(_authMessage(e));
    }
  }

  @override
  Future<UserModel> signIn({
    required String email,
    required String password,
  }) async {
    try {
      final credential = await _auth.signInWithEmailAndPassword(
        email: email,
        password: password,
      );
      final user = credential.user!;
      await user.reload();
      final fresh = _auth.currentUser!;
      return _toUserModel(fresh, await _readProfile(fresh.uid));
    } on FirebaseAuthException catch (e) {
      throw Exception(_authMessage(e));
    }
  }

  @override
  Future<void> signOut() => _auth.signOut();

  @override
  Future<void> sendEmailVerification() async {
    try {
      await _requireUser.sendEmailVerification();
    } on FirebaseAuthException catch (e) {
      throw Exception(_authMessage(e));
    }
  }

  @override
  Future<bool> reloadEmailVerified() async {
    await _requireUser.reload();
    return _auth.currentUser?.emailVerified ?? false;
  }

  @override
  Future<UserModel> ensureProfileInitialized({
    required String fullName,
    required String phoneNumber,
    required String country,
  }) async {
    try {
      final callable = _functions.httpsCallable('initializeUserProfile');
      final result = await callable.call(<String, dynamic>{
        'fullName': fullName,
        'phoneNumber': phoneNumber,
        'country': country,
      });
      final data = Map<String, dynamic>.from(
        (result.data as Map)['profile'] as Map,
      );
      return _toUserModel(_requireUser, data);
    } on FirebaseFunctionsException catch (e) {
      throw Exception(_functionsMessage(e));
    } on FirebaseAuthException catch (e) {
      throw Exception(_authMessage(e));
    }
  }

  @override
  Future<UserModel> updateProfile({
    required String fullName,
    required String phoneNumber,
    required String country,
  }) async {
    final user = _requireUser;
    try {
      // The Firestore rules only allow these fields and only on the user's own
      // document — status, verification and financial fields are server-only.
      await _profileRef(user.uid).update(<String, dynamic>{
        'fullName': fullName,
        'phoneNumber': phoneNumber,
        'country': country,
      });
      return _toUserModel(user, await _readProfile(user.uid));
    } on FirebaseException {
      throw Exception('Profile could not be saved. Please try again later.');
    }
  }

  @override
  Future<void> sendPasswordResetEmail(String email) async {
    try {
      await _auth.sendPasswordResetEmail(email: email);
    } on FirebaseAuthException catch (e) {
      throw Exception(_authMessage(e));
    }
  }
}
