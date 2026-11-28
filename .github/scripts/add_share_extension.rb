#!/usr/bin/env ruby
# Adds the "Share to Arise To Do" extension (native/share-extension) to the To Duo iOS project: the share sheet's
# Arise To Do button, which reads a shared screenshot, text or link and turns it into to-dos.
#
#   ruby add_share_extension.rb <App.xcodeproj> <host bundle id>
#
# The extension is AriseShare, bundle id <host>.share. It leaves the to-dos in a keychain item shared with the app
# (keychain group <team>.<host>.shared; the app reads it with AriseWidgets.takeActions). Run after
# `npx cap add ios && npx cap sync ios` (and after add_widget.rb, whose "Embed Foundation Extensions" phase it
# shares). For a signed build set SIGN_TEAM, SHARE_PROFILE (the provisioning profile's name) and BUILD_NUMBER; the
# app's entitlements must then list <team>.<host> and <team>.<host>.shared under keychain-access-groups.
require "xcodeproj"
require "fileutils"

project_path, host = ARGV
abort "usage: add_share_extension.rb <App.xcodeproj> <host bundle id>" unless project_path && host
root = File.expand_path("../..", __dir__)
ios_dir = File.dirname(project_path)
dir = File.join(ios_dir, "AriseShare")
FileUtils.mkdir_p(dir)
FileUtils.cp(File.join(root, "native/share-extension/ShareViewController.swift"), dir)
FileUtils.cp(File.join(root, "native/share-extension/ShareTodos.js"), dir)
File.write(File.join(dir, "Info.plist"), <<~PLIST)
  <?xml version="1.0" encoding="UTF-8"?>
  <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
  <plist version="1.0"><dict>
    <key>CFBundleDevelopmentRegion</key><string>$(DEVELOPMENT_LANGUAGE)</string>
    <key>CFBundleDisplayName</key><string>Arise To Do</string>
    <key>CFBundleExecutable</key><string>$(EXECUTABLE_NAME)</string>
    <key>CFBundleIdentifier</key><string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
    <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
    <key>CFBundleName</key><string>$(PRODUCT_NAME)</string>
    <key>CFBundlePackageType</key><string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
    <key>CFBundleShortVersionString</key><string>$(MARKETING_VERSION)</string>
    <key>CFBundleVersion</key><string>#{ENV["BUILD_NUMBER"] || "$(CURRENT_PROJECT_VERSION)"}</string>
    <key>NSExtension</key><dict>
      <key>NSExtensionPointIdentifier</key><string>com.apple.share-services</string>
      <key>NSExtensionPrincipalClass</key><string>ShareViewController</string>
      <key>NSExtensionAttributes</key><dict>
        <key>NSExtensionActivationRule</key><dict>
          <key>NSExtensionActivationSupportsImageWithMaxCount</key><integer>5</integer>
          <key>NSExtensionActivationSupportsText</key><true/>
          <key>NSExtensionActivationSupportsWebURLWithMaxCount</key><integer>1</integer>
        </dict>
      </dict>
    </dict>
  </dict></plist>
PLIST
# The extension's only keychain group is the one it shares with the app (the app lists it second, after its own),
# so the item it writes lands there without naming it. Every App Store profile allows the team's keychain groups.
team = ENV["SIGN_TEAM"].to_s
keychain = team.empty? ? "" : "<key>keychain-access-groups</key><array><string>#{team}.#{host}.shared</string></array>"
File.write(File.join(dir, "AriseShare.entitlements"), <<~PLIST)
  <?xml version="1.0" encoding="UTF-8"?>
  <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
  <plist version="1.0"><dict>#{keychain}</dict></plist>
PLIST

proj = Xcodeproj::Project.open(project_path)
app = proj.targets.find { |t| t.name == "App" } or abort "no App target"
abort "AriseShare is already in the project" if proj.targets.any? { |t| t.name == "AriseShare" }

ext = proj.new_target(:app_extension, "AriseShare", :ios, "17.0")
group = proj.main_group.new_group("AriseShare", "AriseShare")
swift = group.new_file("ShareViewController.swift")
js = group.new_file("ShareTodos.js")
group.new_file("Info.plist")
group.new_file("AriseShare.entitlements")
ext.add_file_references([swift])
ext.add_resources([js])

app_cfg = app.build_configurations.first.build_settings
ext.build_configurations.each do |c|
  s = c.build_settings
  s["PRODUCT_BUNDLE_IDENTIFIER"] = "#{host}.share"
  s["PRODUCT_NAME"] = "$(TARGET_NAME)"
  s["INFOPLIST_FILE"] = "AriseShare/Info.plist"
  s["CODE_SIGN_ENTITLEMENTS"] = "AriseShare/AriseShare.entitlements"
  s["SWIFT_VERSION"] = "5.0"
  s["TARGETED_DEVICE_FAMILY"] = "1,2"
  s["IPHONEOS_DEPLOYMENT_TARGET"] = "17.0"
  s["SKIP_INSTALL"] = "YES"
  s["MARKETING_VERSION"] = app_cfg["MARKETING_VERSION"] || "1.0"
  s["CURRENT_PROJECT_VERSION"] = app_cfg["CURRENT_PROJECT_VERSION"] || "1"
  s["LD_RUNPATH_SEARCH_PATHS"] = ["$(inherited)", "@executable_path/Frameworks", "@executable_path/../../Frameworks"]
  s["GENERATE_INFOPLIST_FILE"] = "NO"
  s["APPLICATION_EXTENSION_API_ONLY"] = "YES"
end

app.add_dependency(ext)
embed = app.copy_files_build_phases.find { |p| p.name == "Embed Foundation Extensions" } || begin
  phase = app.new_copy_files_build_phase("Embed Foundation Extensions")
  phase.symbol_dst_subfolder_spec = :plug_ins
  phase
end
build_file = embed.add_file_reference(ext.product_reference, true)
build_file.settings = { "ATTRIBUTES" => ["RemoveHeadersOnCopy"] }

if ENV["SIGN_TEAM"]
  ext.build_configurations.each do |c|
    next unless c.name == "Release"
    c.build_settings["CODE_SIGN_STYLE"] = "Manual"
    c.build_settings["DEVELOPMENT_TEAM"] = ENV["SIGN_TEAM"]
    c.build_settings["CODE_SIGN_IDENTITY"] = "Apple Distribution"
    c.build_settings["PROVISIONING_PROFILE_SPECIFIER"] = ENV.fetch("SHARE_PROFILE")
  end
end

proj.save
puts "Added AriseShare (#{host}.share): Share to Arise To Do"
