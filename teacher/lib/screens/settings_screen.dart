import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../services/settings_service.dart';
import '../services/auth_service.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.of(context).size;
    final isMobile = size.width < 600;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Settings',
          style: GoogleFonts.poppins(
            fontWeight: FontWeight.w600,
          ),
        ),
        backgroundColor: const Color(0xFF76A6F6),
        foregroundColor: Colors.white,
        elevation: 0,
      ),
      body: Container(
        color: const Color(0xFFF8FAFF),
        child: ListView(
          padding: EdgeInsets.all(isMobile ? 12 : 16),
          children: [
            // Video Settings Section
            _SectionHeader(
              title: 'Video Settings',
              icon: Icons.videocam,
              isMobile: isMobile,
            ),
            const SizedBox(height: 8),
            _SettingsCard(
              isMobile: isMobile,
              child: Consumer<SettingsService>(
                builder: (context, settings, _) {
                  return Column(
                    children: [
                      _ModernSwitchTile(
                        title: 'HD Video Quality',
                        subtitle: '1280x720 @ 30fps (uses more bandwidth)',
                        value: settings.hdVideo,
                        onChanged: (value) {
                          settings.setHdVideo(value);
                        },
                        icon: Icons.high_quality,
                        isMobile: isMobile,
                      ),
                      Divider(height: 1, color: Colors.grey.shade200),
                      _InfoTile(
                        icon: Icons.info_outline,
                        title: 'Current Resolution',
                        subtitle: settings.hdVideo
                            ? '1280x720 (HD)'
                            : '640x480 (Standard)',
                        isMobile: isMobile,
                      ),
                    ],
                  );
                },
              ),
            ),

            SizedBox(height: isMobile ? 16 : 20),

            // Audio & Video Defaults Section
            _SectionHeader(
              title: 'Default Settings',
              icon: Icons.settings_voice,
              isMobile: isMobile,
            ),
            const SizedBox(height: 8),
            _SettingsCard(
              isMobile: isMobile,
              child: Consumer<SettingsService>(
                builder: (context, settings, _) {
                  return Column(
                    children: [
                      _ModernSwitchTile(
                        title: 'Microphone On by Default',
                        subtitle: 'Start calls with microphone enabled',
                        value: settings.microphoneDefault,
                        onChanged: (value) {
                          settings.setMicrophoneDefault(value);
                        },
                        icon: Icons.mic,
                        isMobile: isMobile,
                      ),
                      Divider(height: 1, color: Colors.grey.shade200),
                      _ModernSwitchTile(
                        title: 'Camera On by Default',
                        subtitle: 'Start calls with camera enabled',
                        value: settings.cameraDefault,
                        onChanged: (value) {
                          settings.setCameraDefault(value);
                        },
                        icon: Icons.videocam,
                        isMobile: isMobile,
                      ),
                    ],
                  );
                },
              ),
            ),

            SizedBox(height: isMobile ? 16 : 20),

            // Account Section
            _SectionHeader(
              title: 'Account',
              icon: Icons.person,
              isMobile: isMobile,
            ),
            const SizedBox(height: 8),
            _SettingsCard(
              isMobile: isMobile,
              child: Consumer<AuthService>(
                builder: (context, auth, _) {
                  return Column(
                    children: [
                      _InfoTile(
                        icon: Icons.person,
                        title: 'Name',
                        subtitle: auth.userName,
                        isMobile: isMobile,
                      ),
                      Divider(height: 1, color: Colors.grey.shade200),
                      _InfoTile(
                        icon: Icons.email,
                        title: 'Email',
                        subtitle: auth.userEmail,
                        isMobile: isMobile,
                      ),
                      Divider(height: 1, color: Colors.grey.shade200),
                      _InfoTile(
                        icon: Icons.badge,
                        title: 'Role',
                        subtitle: 'Teacher',
                        isMobile: isMobile,
                        trailing: Container(
                          padding: EdgeInsets.symmetric(
                            horizontal: isMobile ? 10 : 12,
                            vertical: isMobile ? 4 : 6,
                          ),
                          decoration: BoxDecoration(
                            gradient: const LinearGradient(
                              begin: Alignment.topLeft,
                              end: Alignment.bottomRight,
                              colors: [
                                Color(0xFF76A6F6),
                                Color(0xFF5A8EDB),
                              ],
                            ),
                            borderRadius: BorderRadius.circular(20),
                          ),
                          child: Text(
                            'TEACHER',
                            style: GoogleFonts.poppins(
                              fontSize: isMobile ? 10 : 11,
                              fontWeight: FontWeight.w700,
                              color: Colors.white,
                              letterSpacing: 0.8,
                            ),
                          ),
                        ),
                      ),
                    ],
                  );
                },
              ),
            ),

            SizedBox(height: isMobile ? 16 : 20),

            // Actions Section
            _SectionHeader(
              title: 'Actions',
              icon: Icons.tune,
              isMobile: isMobile,
            ),
            const SizedBox(height: 8),
            _SettingsCard(
              isMobile: isMobile,
              child: Consumer<SettingsService>(
                builder: (context, settings, _) {
                  return _ActionTile(
                    icon: Icons.restore,
                    title: 'Reset to Defaults',
                    subtitle: 'Reset all settings to default values',
                    isMobile: isMobile,
                    onTap: () async {
                      final confirmed = await showDialog<bool>(
                        context: context,
                        builder: (context) => AlertDialog(
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(16),
                          ),
                          title: Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.all(8),
                                decoration: BoxDecoration(
                                  color: const Color(0xFF76A6F6).withOpacity(0.1),
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: const Icon(
                                  Icons.restore,
                                  color: Color(0xFF76A6F6),
                                  size: 24,
                                ),
                              ),
                              const SizedBox(width: 12),
                              Text(
                                'Reset Settings',
                                style: GoogleFonts.poppins(
                                  fontSize: 18,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                          content: Text(
                            'Are you sure you want to reset all settings to their default values?',
                            style: GoogleFonts.poppins(fontSize: 14),
                          ),
                          actions: [
                            TextButton(
                              onPressed: () => Navigator.pop(context, false),
                              style: TextButton.styleFrom(
                                foregroundColor: Colors.grey[700],
                              ),
                              child: Text(
                                'Cancel',
                                style: GoogleFonts.poppins(),
                              ),
                            ),
                            FilledButton(
                              onPressed: () => Navigator.pop(context, true),
                              style: FilledButton.styleFrom(
                                backgroundColor: const Color(0xFF76A6F6),
                              ),
                              child: Text(
                                'Reset',
                                style: GoogleFonts.poppins(
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ),
                      );

                      if (confirmed == true) {
                        await settings.resetToDefaults();
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Row(
                                children: [
                                  const Icon(
                                    Icons.check_circle,
                                    color: Colors.white,
                                    size: 20,
                                  ),
                                  const SizedBox(width: 12),
                                  Text(
                                    'Settings reset to defaults',
                                    style: GoogleFonts.poppins(fontSize: 14),
                                  ),
                                ],
                              ),
                              backgroundColor: Colors.green,
                              behavior: SnackBarBehavior.floating,
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(8),
                              ),
                              margin: const EdgeInsets.all(16),
                            ),
                          );
                        }
                      }
                    },
                  );
                },
              ),
            ),

            SizedBox(height: isMobile ? 16 : 20),

            // About Section
            _SectionHeader(
              title: 'About',
              icon: Icons.info,
              isMobile: isMobile,
            ),
            const SizedBox(height: 8),
            _SettingsCard(
              isMobile: isMobile,
              child: Column(
                children: [
                  _InfoTile(
                    icon: Icons.info,
                    title: 'App Name',
                    subtitle: 'Tarteel Teacher Desktop',
                    isMobile: isMobile,
                  ),
                  Divider(height: 1, color: Colors.grey.shade200),
                  _InfoTile(
                    icon: Icons.verified,
                    title: 'Version',
                    subtitle: '1.0.0+1',
                    isMobile: isMobile,
                  ),
                ],
              ),
            ),

            SizedBox(height: isMobile ? 24 : 32),
          ],
        ),
      ),
    );
  }
}

class _SectionHeader extends StatelessWidget {
  final String title;
  final IconData icon;
  final bool isMobile;

  const _SectionHeader({
    required this.title,
    required this.icon,
    required this.isMobile,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.symmetric(
        horizontal: isMobile ? 4 : 8,
        vertical: isMobile ? 8 : 12,
      ),
      child: Row(
        children: [
          Container(
            padding: EdgeInsets.all(isMobile ? 6 : 8),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  Color(0xFF76A6F6),
                  Color(0xFF5A8EDB),
                ],
              ),
              borderRadius: BorderRadius.circular(10),
              boxShadow: [
                BoxShadow(
                  color: const Color(0xFF76A6F6).withOpacity(0.3),
                  blurRadius: 6,
                  offset: const Offset(0, 3),
                ),
              ],
            ),
            child: Icon(
              icon,
              size: isMobile ? 16 : 18,
              color: Colors.white,
            ),
          ),
          SizedBox(width: isMobile ? 10 : 12),
          Text(
            title,
            style: GoogleFonts.poppins(
              fontSize: isMobile ? 15 : 16,
              fontWeight: FontWeight.w700,
              color: const Color(0xFF1F2937),
              letterSpacing: -0.3,
            ),
          ),
        ],
      ),
    );
  }
}

class _SettingsCard extends StatelessWidget {
  final Widget child;
  final bool isMobile;

  const _SettingsCard({
    required this.child,
    required this.isMobile,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: Colors.grey.shade200),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.04),
            blurRadius: 8,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: child,
    );
  }
}

class _ModernSwitchTile extends StatelessWidget {
  final String title;
  final String subtitle;
  final bool value;
  final ValueChanged<bool> onChanged;
  final IconData icon;
  final bool isMobile;

  const _ModernSwitchTile({
    required this.title,
    required this.subtitle,
    required this.value,
    required this.onChanged,
    required this.icon,
    required this.isMobile,
  });

  @override
  Widget build(BuildContext context) {
    return ListTile(
      contentPadding: EdgeInsets.symmetric(
        horizontal: isMobile ? 16 : 20,
        vertical: isMobile ? 8 : 12,
      ),
      leading: Container(
        padding: EdgeInsets.all(isMobile ? 8 : 10),
        decoration: BoxDecoration(
          color: const Color(0xFF76A6F6).withOpacity(0.1),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Icon(
          icon,
          size: isMobile ? 20 : 24,
          color: const Color(0xFF76A6F6),
        ),
      ),
      title: Text(
        title,
        style: GoogleFonts.poppins(
          fontSize: isMobile ? 14 : 15,
          fontWeight: FontWeight.w600,
          color: const Color(0xFF1F2937),
        ),
      ),
      subtitle: Padding(
        padding: const EdgeInsets.only(top: 4),
        child: Text(
          subtitle,
          style: GoogleFonts.poppins(
            fontSize: isMobile ? 12 : 13,
            color: Colors.grey[600],
          ),
        ),
      ),
      trailing: Switch(
        value: value,
        onChanged: onChanged,
        activeColor: const Color(0xFF76A6F6),
      ),
    );
  }
}

class _InfoTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final bool isMobile;
  final Widget? trailing;

  const _InfoTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.isMobile,
    this.trailing,
  });

  @override
  Widget build(BuildContext context) {
    return ListTile(
      contentPadding: EdgeInsets.symmetric(
        horizontal: isMobile ? 16 : 20,
        vertical: isMobile ? 8 : 12,
      ),
      leading: Container(
        padding: EdgeInsets.all(isMobile ? 8 : 10),
        decoration: BoxDecoration(
          color: const Color(0xFF76A6F6).withOpacity(0.1),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Icon(
          icon,
          size: isMobile ? 20 : 24,
          color: const Color(0xFF76A6F6),
        ),
      ),
      title: Text(
        title,
        style: GoogleFonts.poppins(
          fontSize: isMobile ? 14 : 15,
          fontWeight: FontWeight.w600,
          color: const Color(0xFF1F2937),
        ),
      ),
      subtitle: Padding(
        padding: const EdgeInsets.only(top: 4),
        child: Text(
          subtitle,
          style: GoogleFonts.poppins(
            fontSize: isMobile ? 12 : 13,
            color: Colors.grey[600],
          ),
        ),
      ),
      trailing: trailing,
    );
  }
}

class _ActionTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final bool isMobile;
  final VoidCallback onTap;

  const _ActionTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.isMobile,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return ListTile(
      contentPadding: EdgeInsets.symmetric(
        horizontal: isMobile ? 16 : 20,
        vertical: isMobile ? 8 : 12,
      ),
      leading: Container(
        padding: EdgeInsets.all(isMobile ? 8 : 10),
        decoration: BoxDecoration(
          color: Colors.orange.withOpacity(0.1),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Icon(
          icon,
          size: isMobile ? 20 : 24,
          color: Colors.orange,
        ),
      ),
      title: Text(
        title,
        style: GoogleFonts.poppins(
          fontSize: isMobile ? 14 : 15,
          fontWeight: FontWeight.w600,
          color: const Color(0xFF1F2937),
        ),
      ),
      subtitle: Padding(
        padding: const EdgeInsets.only(top: 4),
        child: Text(
          subtitle,
          style: GoogleFonts.poppins(
            fontSize: isMobile ? 12 : 13,
            color: Colors.grey[600],
          ),
        ),
      ),
      trailing: Icon(
        Icons.arrow_forward_ios,
        size: isMobile ? 16 : 18,
        color: Colors.grey[400],
      ),
      onTap: onTap,
    );
  }
}
