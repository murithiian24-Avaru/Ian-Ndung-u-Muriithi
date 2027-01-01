import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:adlease/providers/auth_provider.dart';
import 'package:adlease/providers/ad_provider.dart';
import 'package:adlease/screens/home/home_screen.dart';
import 'package:adlease/screens/ads/ads_screen.dart';
import 'package:adlease/screens/profile/profile_screen.dart';

class MainNavigation extends StatefulWidget {
  const MainNavigation({super.key});

  @override
  State<MainNavigation> createState() => _MainNavigationState();
}

class _MainNavigationState extends State<MainNavigation> {
  int _currentIndex = 0;

  // The wallet and ownership tabs were removed: AdLease is an advertising
  // platform, and balances, rewards and device credit are disabled product
  // features (see lib/config/features.dart).
  final List<Widget> _screens = const [
    HomeScreen(),
    AdsScreen(),
    ProfileScreen(),
  ];

  @override
  void initState() {
    super.initState();
    // Load after the first frame: the providers notify listeners as soon as
    // loading starts, which is not allowed while the tree is being built.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _loadData();
    });
  }

  Future<void> _loadData() async {
    final user = context.read<AuthProvider>().user;
    if (user != null) {
      await context.read<AdProvider>().loadAds(user.uid);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(index: _currentIndex, children: _screens),
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: _currentIndex,
        onTap: (index) {
          setState(() {
            _currentIndex = index;
          });
        },
        items: const [
          BottomNavigationBarItem(
            icon: Icon(Icons.home_outlined),
            activeIcon: Icon(Icons.home),
            label: 'Home',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.play_circle_outline),
            activeIcon: Icon(Icons.play_circle),
            label: 'Ads',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.person_outline),
            activeIcon: Icon(Icons.person),
            label: 'Profile',
          ),
        ],
      ),
    );
  }
}
