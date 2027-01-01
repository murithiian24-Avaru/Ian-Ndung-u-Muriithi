/// Product switches for features that are deliberately turned off.
///
/// AdLease is an advertisers-first advertising platform. Every switch below is
/// false and must stay false until the matching capability is designed,
/// reviewed and approved separately. Disabled code is kept in the tree,
/// unreachable, so nothing is deleted and no history is lost.
class AppFeatures {
  AppFeatures._();

  /// Watch-to-earn rewards are off: users are never paid, credited or given
  /// any financial incentive for watching or clicking advertisements.
  static const bool watchToEarnEnabled = false;

  /// User reward balances and the wallet are off while there is no approved
  /// payout system. The wallet tab and balance displays are hidden.
  static const bool walletEnabled = false;

  /// Device ownership credit (paying off a phone with ad views) is off: it is
  /// a financing-style benefit and is not part of the advertising product.
  static const bool ownershipEnabled = false;

  /// Withdrawals are hidden until a secure, approved payout system exists.
  /// While false, the app shows no withdraw buttons and has no withdrawal
  /// route. The withdrawal screen and any locally stored requests are kept,
  /// unused, so nothing is deleted.
  static const bool withdrawalsEnabled = false;

  /// The referral programme is off: it was built around referral rewards and
  /// is not shown while rewards do not exist.
  static const bool referralEnabled = false;

  /// Financing applications and approvals are off. Nothing in the app may
  /// apply for, approve or advertise device financing.
  static const bool financingEnabled = false;
}
