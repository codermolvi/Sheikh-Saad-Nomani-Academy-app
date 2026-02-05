#!/usr/bin/env ruby

require 'xcodeproj'

# iOS Project
puts "📱 Processing iOS project..."
ios_project_path = 'ios/Runner.xcodeproj'
ios_project = Xcodeproj::Project.open(ios_project_path)
ios_target = ios_project.targets.first

ios_swift_files = [
  'ios/Runner/AudioSessionManager.swift',
  'ios/Runner/CallKitManager.swift',
  'ios/Runner/CallState.swift',
  'ios/Runner/Constants.swift',
  'ios/Runner/FCMManager.swift',
  'ios/Runner/MethodChannelHandler.swift',
  'ios/Runner/MissedCallNotificationManager.swift',
  'ios/Runner/NetworkService.swift',
  'ios/Runner/PushKitManager.swift'
]

# Find or create the Runner group
runner_group = ios_project.main_group.find_subpath('Runner', true)

ios_swift_files.each do |file_path|
  file_name = File.basename(file_path)

  # Check if file already exists in project
  existing_file = runner_group.files.find { |f| f.path == file_name }

  if existing_file
    puts "  ⚠️  #{file_name} already in project"
  else
    # Add file to project
    file_ref = runner_group.new_file(file_path)

    # Add to build phase
    ios_target.source_build_phase.add_file_reference(file_ref)

    puts "  ✅ Added #{file_name}"
  end
end

# Add entitlements file
entitlements_path = 'ios/Runner/Runner.entitlements'
entitlements_ref = runner_group.files.find { |f| f.path == 'Runner.entitlements' }
if !entitlements_ref
  runner_group.new_file(entitlements_path)
  puts "  ✅ Added Runner.entitlements"
end

# Set CODE_SIGN_ENTITLEMENTS
ios_target.build_configurations.each do |config|
  config.build_settings['CODE_SIGN_ENTITLEMENTS'] = 'Runner/Runner.entitlements'
end

ios_project.save
puts "✅ iOS project updated successfully!\n"

# macOS Project
puts "💻 Processing macOS project..."
macos_project_path = 'macos/Runner.xcodeproj'
macos_project = Xcodeproj::Project.open(macos_project_path)
macos_target = macos_project.targets.first

macos_swift_files = [
  'macos/Runner/Constants.swift',
  'macos/Runner/FCMManager.swift',
  'macos/Runner/MethodChannelHandler.swift',
  'macos/Runner/NetworkService.swift',
  'macos/Runner/NotificationManager.swift'
]

# Find or create the Runner group
macos_runner_group = macos_project.main_group.find_subpath('Runner', true)

macos_swift_files.each do |file_path|
  file_name = File.basename(file_path)

  # Check if file already exists in project
  existing_file = macos_runner_group.files.find { |f| f.path == file_name }

  if existing_file
    puts "  ⚠️  #{file_name} already in project"
  else
    # Add file to project
    file_ref = macos_runner_group.new_file(file_path)

    # Add to build phase
    macos_target.source_build_phase.add_file_reference(file_ref)

    puts "  ✅ Added #{file_name}"
  end
end

macos_project.save
puts "✅ macOS project updated successfully!\n"

puts "🎉 All files added to Xcode projects!"
puts ""
puts "Next steps:"
puts "1. Build iOS: cd ios && xcodebuild -workspace Runner.xcworkspace -scheme Runner -configuration Debug -sdk iphonesimulator"
puts "2. Build macOS: cd macos && xcodebuild -workspace Runner.xcworkspace -scheme Runner -configuration Debug"
