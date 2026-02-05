import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../services/auth_service.dart';
import '../services/webrtc_service.dart';
import '../services/app_config_service.dart';
import '../services/settings_service.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen>
    with SingleTickerProviderStateMixin {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;
  bool _isLoading = false;
  bool _rememberMe = true;
  AnimationController? _animController;
  Animation<double>? _fadeIn;
  Animation<double>? _scaleIn;
  Animation<double>? _ringFade;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    _animController?.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    _initAnimations();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _loadRememberedLogin();
    });
  }

  Future<void> _loadRememberedLogin() async {
    final settingsService = context.read<SettingsService>();
    if (!settingsService.isInitialized) {
      await settingsService.initialize();
    }
    if (!mounted) return;
    setState(() {
      _rememberMe = settingsService.rememberMe;
      if (_rememberMe && settingsService.rememberedEmail.isNotEmpty) {
        _emailController.text = settingsService.rememberedEmail;
      }
    });
  }

  void _initAnimations() {
    _animController ??= AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 900),
    );
    _fadeIn ??= CurvedAnimation(
      parent: _animController!,
      curve: Curves.easeOutCubic,
    );
    _scaleIn ??= Tween<double>(begin: 0.96, end: 1.0).animate(
      CurvedAnimation(parent: _animController!, curve: Curves.easeOutCubic),
    );
    _ringFade ??= Tween<double>(begin: 0.0, end: 1.0).animate(
      CurvedAnimation(parent: _animController!, curve: Curves.easeOut),
    );
    _animController!.forward();
  }

  Future<void> _handleLogin() async {
    if (!_formKey.currentState!.validate()) {
      return;
    }

    setState(() {
      _isLoading = true;
    });

    final authService = context.read<AuthService>();
    final error = await authService.signIn(
      _emailController.text.trim(),
      _passwordController.text,
    );

    if (!mounted) return;

    setState(() {
      _isLoading = false;
    });

    if (error != null) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(error),
          backgroundColor: Colors.red,
          behavior: SnackBarBehavior.floating,
        ),
      );
    } else {
      final settingsService = context.read<SettingsService>();
      if (_rememberMe) {
        await settingsService.setRememberedEmail(_emailController.text.trim());
      } else {
        await settingsService.setRememberedEmail('');
      }
      // Login successful - connect WebRTC
      if (mounted) {
        final webrtcService = context.read<WebRTCService>();
        final configService = context.read<AppConfigService>();
        final settingsService = context.read<SettingsService>();
        final user = authService.currentUser!;
        final socketUrl = configService.getSocketUrl();

        // Link settings to WebRTC
        webrtcService.setSettingsService(settingsService);

        // Configure TURN server before connecting
        webrtcService.configureTurnServer(configService.getTurnConfig());

        // Connect to socket
        webrtcService.connect(
          user.uid,
          user.username,
          socketUrl: socketUrl,
        );

        debugPrint('✅ WebRTC connected after login');
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    _initAnimations();
    const brand = Color(0xFF73390A); // Brown theme
    const brandDark = Color(0xFF5A2A08);
    final size = MediaQuery.of(context).size;
    final isMobile = size.width < 600;

    return Scaffold(
      body: Container(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              brand.withOpacity(0.1),
              const Color(0xFFFAF0E0), // Cream background
            ],
          ),
        ),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: EdgeInsets.all(isMobile ? 16.0 : 24.0),
              child: FadeTransition(
                opacity: _fadeIn!,
                child: ScaleTransition(
                  scale: _scaleIn!,
                  child: Container(
                    constraints: BoxConstraints(
                      maxWidth: isMobile ? double.infinity : 440,
                    ),
                    child: Card(
                      elevation: 8,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(24),
                      ),
                      child: Padding(
                        padding: EdgeInsets.all(isMobile ? 24.0 : 40.0),
                        child: Form(
                          key: _formKey,
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                                              Center(
                                                child: Image.asset(
                                                  'assets/images/logo.png',
                                                  width: 80,
                                                  height: 80,
                                                  fit: BoxFit.contain,
                                                ),
                                              ),
                                              const SizedBox(height: 12),
                                              Text(
                                                'Sheikh Saad Nomani Academy',
                                                style: GoogleFonts.poppins(
                                                  fontSize: isMobile ? 15 : 16,
                                                  fontWeight: FontWeight.w600,
                                                  color:
                                                      const Color(0xFF0F172A),
                                                ),
                                                textAlign: TextAlign.center,
                                                maxLines: 2,
                                                softWrap: true,
                                                overflow: TextOverflow.fade,
                                              ),
                                              const SizedBox(height: 6),
                                              Text(
                                                'SIGN IN',
                                                style: GoogleFonts.poppins(
                                                  fontSize: isMobile ? 18 : 20,
                                                  fontWeight: FontWeight.w700,
                                                  letterSpacing: 1.2,
                                                  color:
                                                      const Color(0xFF0F172A),
                                                ),
                                                textAlign: TextAlign.center,
                                                maxLines: 1,
                                                overflow: TextOverflow.fade,
                                              ),
                                              const SizedBox(height: 4),
                                              Text(
                                                'ACCESS YOUR TEACHER PORTAL',
                                                style: GoogleFonts.poppins(
                                                  fontSize: 10,
                                                  fontWeight: FontWeight.w600,
                                                  letterSpacing: isMobile ? 1.0 : 1.4,
                                                  color:
                                                      const Color(0xFF64748B),
                                                ),
                                                textAlign: TextAlign.center,
                                                maxLines: 2,
                                                softWrap: true,
                                              ),
                                              const SizedBox(height: 8),
                                              Text(
                                                'Powered by Multaqa',
                                                style: GoogleFonts.poppins(
                                                  fontSize: isMobile ? 14 : 15,
                                                  fontWeight: FontWeight.w500,
                                                  fontStyle: FontStyle.italic,
                                                  color: const Color(0xFF64748B).withOpacity(0.75),
                                                ),
                                                textAlign: TextAlign.center,
                                                maxLines: 2,
                                                softWrap: true,
                                              ),
                                              const SizedBox(height: 12),
                                              Center(
                                                child: Container(
                                                  width: 64,
                                                  height: 1,
                                                  color:
                                                      const Color(0xFFE2E8F0),
                                                ),
                                              ),
                                              const SizedBox(height: 16),
                                              TextFormField(
                                                    controller:
                                                        _emailController,
                                                    keyboardType: TextInputType
                                                        .emailAddress,
                                                    textInputAction:
                                                        TextInputAction.next,
                                                    enabled: !_isLoading,
                                                    decoration: InputDecoration(
                                                      hintText: 'USERNAME',
                                                      hintStyle:
                                                          GoogleFonts.poppins(
                                                        fontSize: 12,
                                                        letterSpacing: 1.2,
                                                        color: const Color(
                                                            0xFF94A3B8),
                                                      ),
                                                      prefixIcon: const Icon(
                                                          Icons.person_outline),
                                                      contentPadding:
                                                          const EdgeInsets
                                                              .symmetric(
                                                        horizontal: 16,
                                                        vertical: 12,
                                                      ),
                                                      filled: true,
                                                      fillColor: const Color(
                                                          0xFFFAF0E0),
                                                      border:
                                                          OutlineInputBorder(
                                                        borderRadius:
                                                            BorderRadius
                                                                .circular(999),
                                                        borderSide:
                                                            const BorderSide(
                                                                color: Color(
                                                                    0xFFE2E8F0)),
                                                      ),
                                                      enabledBorder:
                                                          OutlineInputBorder(
                                                        borderRadius:
                                                            BorderRadius
                                                                .circular(999),
                                                        borderSide:
                                                            const BorderSide(
                                                                color: Color(
                                                                    0xFFE2E8F0)),
                                                      ),
                                                      focusedBorder:
                                                          OutlineInputBorder(
                                                        borderRadius:
                                                            BorderRadius
                                                                .circular(999),
                                                        borderSide: BorderSide(
                                                            color: brand,
                                                            width: 1.2),
                                                      ),
                                                    ),
                                                    validator: (value) {
                                                      if (value == null ||
                                                          value
                                                              .trim()
                                                              .isEmpty) {
                                                        return 'Please enter your email';
                                                      }
                                                      if (!value
                                                          .contains('@')) {
                                                        return 'Please enter a valid email';
                                                      }
                                                      return null;
                                                    },
                                              ),
                                              const SizedBox(height: 12),
                                              TextFormField(
                                                    controller:
                                                        _passwordController,
                                                    obscureText:
                                                        _obscurePassword,
                                                    textInputAction:
                                                        TextInputAction.done,
                                                    enabled: !_isLoading,
                                                    onFieldSubmitted: (_) =>
                                                        _handleLogin(),
                                                    decoration: InputDecoration(
                                                      hintText: 'PASSWORD',
                                                      hintStyle:
                                                          GoogleFonts.poppins(
                                                        fontSize: 12,
                                                        letterSpacing: 1.2,
                                                        color: const Color(
                                                            0xFF94A3B8),
                                                      ),
                                                      prefixIcon: const Icon(
                                                          Icons.lock_outline),
                                                      suffixIcon: IconButton(
                                                        icon: Icon(
                                                          _obscurePassword
                                                              ? Icons
                                                                  .visibility_outlined
                                                              : Icons
                                                                  .visibility_off_outlined,
                                                        ),
                                                        onPressed: () {
                                                          setState(() {
                                                            _obscurePassword =
                                                                !_obscurePassword;
                                                          });
                                                        },
                                                      ),
                                                      contentPadding:
                                                          const EdgeInsets
                                                              .symmetric(
                                                        horizontal: 16,
                                                        vertical: 12,
                                                      ),
                                                      filled: true,
                                                      fillColor: const Color(
                                                          0xFFFAF0E0),
                                                      border:
                                                          OutlineInputBorder(
                                                        borderRadius:
                                                            BorderRadius
                                                                .circular(999),
                                                        borderSide:
                                                            const BorderSide(
                                                                color: Color(
                                                                    0xFFE2E8F0)),
                                                      ),
                                                      enabledBorder:
                                                          OutlineInputBorder(
                                                        borderRadius:
                                                            BorderRadius
                                                                .circular(999),
                                                        borderSide:
                                                            const BorderSide(
                                                                color: Color(
                                                                    0xFFE2E8F0)),
                                                      ),
                                                      focusedBorder:
                                                          OutlineInputBorder(
                                                        borderRadius:
                                                            BorderRadius
                                                                .circular(999),
                                                        borderSide: BorderSide(
                                                            color: brand,
                                                            width: 1.2),
                                                      ),
                                                    ),
                                                    validator: (value) {
                                                      if (value == null ||
                                                          value.isEmpty) {
                                                        return 'Please enter your password';
                                                      }
                                                      if (value.length < 6) {
                                                        return 'Password must be at least 6 characters';
                                                      }
                                                      return null;
                                                    },
                                              ),
                                              const SizedBox(height: 10),
                                              isMobile
                                                  ? Column(
                                                      crossAxisAlignment: CrossAxisAlignment.start,
                                                      children: [
                                                        Row(
                                                          children: [
                                                            Checkbox(
                                                              value: _rememberMe,
                                                              activeColor: brand,
                                                              onChanged: (value) {
                                                                setState(() {
                                                                  _rememberMe =
                                                                      value ?? false;
                                                                });
                                                                final settingsService =
                                                                    context.read<
                                                                        SettingsService>();
                                                                settingsService
                                                                    .setRememberMe(
                                                                        _rememberMe);
                                                                if (!_rememberMe) {
                                                                  settingsService
                                                                      .setRememberedEmail(
                                                                          '');
                                                                }
                                                              },
                                                            ),
                                                            Flexible(
                                                              child: Text(
                                                                'REMEMBER ME',
                                                                style:
                                                                    GoogleFonts.poppins(
                                                                  fontSize: 11,
                                                                  fontWeight:
                                                                      FontWeight.w600,
                                                                  letterSpacing: 0.8,
                                                                  color: const Color(
                                                                      0xFF475569),
                                                                ),
                                                                maxLines: 1,
                                                                overflow: TextOverflow.ellipsis,
                                                              ),
                                                            ),
                                                          ],
                                                        ),
                                                        Align(
                                                          alignment: Alignment.centerRight,
                                                          child: TextButton(
                                                            onPressed: _isLoading
                                                                ? null
                                                                : () {
                                                                    ScaffoldMessenger.of(
                                                                            context)
                                                                        .showSnackBar(
                                                                      SnackBar(
                                                                        content:
                                                                            Row(
                                                                          children: [
                                                                            Icon(
                                                                              Icons
                                                                                  .info_outline,
                                                                              color:
                                                                                  Colors.white,
                                                                              size:
                                                                                  20,
                                                                            ),
                                                                            const SizedBox(
                                                                                width:
                                                                                    12),
                                                                            Expanded(
                                                                              child:
                                                                                  Text(
                                                                                'Please contact your administrator to reset your password.',
                                                                                style:
                                                                                    TextStyle(fontSize: 14),
                                                                              ),
                                                                            ),
                                                                          ],
                                                                        ),
                                                                        backgroundColor:
                                                                            brand,
                                                                        behavior:
                                                                            SnackBarBehavior
                                                                                .floating,
                                                                        shape:
                                                                            RoundedRectangleBorder(
                                                                          borderRadius:
                                                                              BorderRadius.circular(
                                                                                  8),
                                                                        ),
                                                                        margin:
                                                                            const EdgeInsets
                                                                                .all(
                                                                                16),
                                                                        duration: const Duration(
                                                                            seconds:
                                                                                4),
                                                                      ),
                                                                    );
                                                                  },
                                                            style: TextButton.styleFrom(
                                                              padding: const EdgeInsets.symmetric(
                                                                horizontal: 8,
                                                                vertical: 4,
                                                              ),
                                                              minimumSize: Size.zero,
                                                              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                                                            ),
                                                            child: Text(
                                                              'FORGOT PASSWORD',
                                                              style: GoogleFonts
                                                                  .poppins(
                                                                fontSize: 10,
                                                                fontWeight:
                                                                    FontWeight.w600,
                                                                letterSpacing: 0.8,
                                                                color: brand,
                                                              ),
                                                              maxLines: 1,
                                                              overflow: TextOverflow.ellipsis,
                                                            ),
                                                          ),
                                                        ),
                                                      ],
                                                    )
                                                  : Row(
                                                      children: [
                                                        Checkbox(
                                                          value: _rememberMe,
                                                          activeColor: brand,
                                                          onChanged: (value) {
                                                            setState(() {
                                                              _rememberMe =
                                                                  value ?? false;
                                                            });
                                                            final settingsService =
                                                                context.read<
                                                                    SettingsService>();
                                                            settingsService
                                                                .setRememberMe(
                                                                    _rememberMe);
                                                            if (!_rememberMe) {
                                                              settingsService
                                                                  .setRememberedEmail(
                                                                      '');
                                                            }
                                                          },
                                                        ),
                                                        Text(
                                                          'REMEMBER ME',
                                                          style:
                                                              GoogleFonts.poppins(
                                                            fontSize: 11,
                                                            fontWeight:
                                                                FontWeight.w600,
                                                            letterSpacing: 0.8,
                                                            color: const Color(
                                                                0xFF475569),
                                                          ),
                                                        ),
                                                        const Spacer(),
                                                        TextButton(
                                                          onPressed: _isLoading
                                                              ? null
                                                              : () {
                                                                  ScaffoldMessenger.of(
                                                                          context)
                                                                      .showSnackBar(
                                                                    SnackBar(
                                                                      content:
                                                                          Row(
                                                                        children: [
                                                                          Icon(
                                                                            Icons
                                                                                .info_outline,
                                                                            color:
                                                                                Colors.white,
                                                                            size:
                                                                                20,
                                                                          ),
                                                                          const SizedBox(
                                                                              width:
                                                                                  12),
                                                                          Expanded(
                                                                            child:
                                                                                Text(
                                                                              'Please contact your administrator to reset your password.',
                                                                              style:
                                                                                  TextStyle(fontSize: 14),
                                                                            ),
                                                                          ),
                                                                        ],
                                                                      ),
                                                                      backgroundColor:
                                                                          brand,
                                                                      behavior:
                                                                          SnackBarBehavior
                                                                              .floating,
                                                                      shape:
                                                                          RoundedRectangleBorder(
                                                                        borderRadius:
                                                                            BorderRadius.circular(
                                                                                8),
                                                                      ),
                                                                      margin:
                                                                          const EdgeInsets
                                                                              .all(
                                                                              16),
                                                                      duration: const Duration(
                                                                          seconds:
                                                                              4),
                                                                    ),
                                                                  );
                                                                },
                                                          style: TextButton.styleFrom(
                                                            padding: const EdgeInsets.symmetric(
                                                              horizontal: 8,
                                                              vertical: 4,
                                                            ),
                                                            minimumSize: Size.zero,
                                                            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                                                          ),
                                                          child: Text(
                                                            'FORGOT PASSWORD',
                                                            style: GoogleFonts
                                                                .poppins(
                                                              fontSize: 10,
                                                              fontWeight:
                                                                  FontWeight.w600,
                                                              letterSpacing: 0.8,
                                                              color: brand,
                                                            ),
                                                          ),
                                                        ),
                                                      ],
                                                    ),
                                              const SizedBox(height: 16),
                                              SizedBox(
                                                    width: double.infinity,
                                                    child: FilledButton(
                                                      onPressed: _isLoading
                                                          ? null
                                                          : _handleLogin,
                                                      style: FilledButton
                                                          .styleFrom(
                                                        padding:
                                                            const EdgeInsets
                                                                .symmetric(
                                                                vertical: 12),
                                                        backgroundColor: brand,
                                                        shape:
                                                            RoundedRectangleBorder(
                                                          borderRadius:
                                                              BorderRadius
                                                                  .circular(
                                                                      999),
                                                        ),
                                                      ),
                                                      child: _isLoading
                                                          ? const SizedBox(
                                                              height: 20,
                                                              width: 20,
                                                              child:
                                                                  CircularProgressIndicator(
                                                                strokeWidth: 2,
                                                                color: Colors
                                                                    .white,
                                                              ),
                                                            )
                                                          : Text(
                                                              'SIGN IN',
                                                              style: GoogleFonts
                                                                  .poppins(
                                                                fontSize: 13,
                                                                fontWeight:
                                                                    FontWeight
                                                                        .w700,
                                                                letterSpacing:
                                                                    1.2,
                                                              ),
                                                            ),
                                                    ),
                                              ),
                                              const SizedBox(height: 16),
                                              // Footer with copyright
                                              Center(
                                                child: Column(
                                                  children: [
                                                    Row(
                                                      mainAxisAlignment: MainAxisAlignment.center,
                                                      children: [
                                                        const Icon(
                                                          Icons.security,
                                                          size: 14,
                                                          color: Color(0xFF94A3B8),
                                                        ),
                                                        const SizedBox(width: 6),
                                                        Flexible(
                                                          child: Text(
                                                            'Secure Login',
                                                            style: GoogleFonts.poppins(
                                                              fontSize: 13,
                                                              fontWeight: FontWeight.w500,
                                                              color: const Color(0xFF94A3B8),
                                                            ),
                                                            maxLines: 1,
                                                            overflow: TextOverflow.ellipsis,
                                                          ),
                                                        ),
                                                      ],
                                                    ),
                                                    const SizedBox(height: 6),
                                                    Text(
                                                      '© Multaqa Platform - All Rights Reserved',
                                                      style: GoogleFonts.poppins(
                                                        fontSize: 13,
                                                        fontWeight: FontWeight.w500,
                                                        letterSpacing: 0.5,
                                                        color: const Color(0xFF94A3B8).withOpacity(0.65),
                                                      ),
                                                      textAlign: TextAlign.center,
                                                      maxLines: 2,
                                                      softWrap: true,
                                                    ),
                                                  ],
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
        ),
      ),
    );
  }
}
