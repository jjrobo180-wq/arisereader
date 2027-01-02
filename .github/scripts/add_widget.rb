#!/usr/bin/env ruby
# Adds the AriseWidgets extension (native/widget-extension/AriseWidgets.swift) to a Capacitor iOS project.
#
#   ruby add_widget.rb <App.xcodeproj> <host bundle id> '[["id1","Name 1"],["id2","Name 2"]]' <tint hex>
#
# <widgets json> is a list of [slot id, widget name] pairs; each gets a simple and a detailed widget.
# The extension is called AriseWidgets, its bundle id is <host>.widgets, and it reads the App Group
# group.<host> that the AriseWidgets plugin writes to. Run after `npx cap add ios && npx cap sync ios`.
# WIDGET_SOURCE (a Swift file, relative to the repository) replaces the standard three-slot widgets with
# an app's own (Arise Notes: notes/ios-app/widgets/NotesWidgets.swift); the widgets json then only counts them.
# For a signed build, also set SIGN_TEAM, APP_PROFILE and WIDGET_PROFILE (provisioning profile names),
# APP_ENTITLEMENTS (path of the app's entitlements, relative to the App folder) and BUILD_NUMBER. Signing
# is then set in the project itself, so the archive command must not override it.
# The Apple side (an App ID for the extension, the App Group, a provisioning profile) is only needed for a
# signed build; a simulator build compiles without them.
require "xcodeproj"
require "json"
require "fileutils"

project_path, host, names_json, tint = ARGV
abort "usage: add_widget.rb <App.xcodeproj> <host bundle id> <widgets json> <tint>" unless project_path && host && names_json
widgets = JSON.parse(names_json) # [["id", "Name"], ...]
abort "need at least one widget" if widgets.empty?
names = widgets.map { |w| w[1] }

root = File.expand_path("../..", __dir__)
own = ENV["WIDGET_SOURCE"].to_s.strip
if own.empty?
  src = File.read(File.join(root, "native/widget-extension/AriseWidgets.swift"))
  # A Link page widget (an id ending in "linkpage") is one widget of its own with a QR code; every other id
  # is a simple widget and a detailed one.
  # An id ending in ".check" is a checklist widget (tap to check off), and one ending in ".live" is the focus
  # timer's Live Activity (Lock Screen and Dynamic Island; the app's Info.plist needs NSSupportsLiveActivities).
  link = ->(w) { w[0].to_s.end_with?("linkpage") }
  check = ->(w) { w[0].to_s.end_with?(".check") }
  live = ->(w) { w[0].to_s.end_with?(".live") }
  # An id ending in ".designs" is Arise To Do's task widgets: Small, Medium, Large and Lock Screen, ten designs
  # each (native/widget-extension/DuoDesigns.swift, added to the file below).
  designs = ->(w) { w[0].to_s.end_with?(".designs") }
  structs = widgets.each_with_index.map do |w, i|
    if link.(w)
      "struct AriseLink#{i}: Widget { var body: some WidgetConfiguration { LinkPageWidget(id: #{w[0].to_json}, name: #{w[1].to_json}).config } }"
    elsif check.(w)
      "struct AriseCheck#{i}: Widget { var body: some WidgetConfiguration { ChecklistWidget(id: #{w[0].to_json}, name: #{w[1].to_json}).config } }"
    elsif live.(w)
      "struct AriseLive#{i}: Widget { var body: some WidgetConfiguration { FocusLiveActivity().config } }"
    elsif designs.(w)
      ""
    else
      "struct AriseSimple#{i}: Widget { var body: some WidgetConfiguration { SimpleWidget(id: #{w[0].to_json}, name: #{w[1].to_json}).config } }
" \
      "struct AriseDetail#{i}: Widget { var body: some WidgetConfiguration { DetailWidget(id: #{w[0].to_json}, name: #{w[1].to_json}).config } }"
    end
  end.join("
")
  bundle = widgets.each_with_index.map do |w, i|
    if link.(w) then "        AriseLink#{i}()"
    elsif check.(w) then "        AriseCheck#{i}()"
    elsif live.(w) then "        AriseLive#{i}()"
    elsif designs.(w) then "        DuoSmallWidgets().body\n        DuoMediumWidgets().body\n        DuoLargeWidgets().body\n        DuoLockWidgets().body\n        DuoMoreWidgets().body\n        DuoPremiumWidgets().body\n        DuoFitWidgets().body\n        DuoLifeWidgets().body\n        DuoLaunchWidgets().body"
    else "        AriseSimple#{i}()
        AriseDetail#{i}()"
    end
  end.join("
")
  src += "\n" + File.read(File.join(root, "native/widget-extension/DuoDesigns.swift")) if widgets.any? { |w| designs.(w) }
  # A widget for every premium plugin (Dec 30, 2026): one for each line of shared/premiumWidgets.json, except the plugins
  # with a widget of their own ("own"). To add one, add its line there; nothing here changes. A bundle body holds at
  # most 10 entries, so they go in sets of 10, and up to 10 sets.
  if widgets.any? { |w| designs.(w) }
    premium = JSON.parse(File.read(File.join(root, "shared/premiumWidgets.json")))
    sizes = { "s" => [".systemSmall"], "m" => [".systemMedium"], "l" => [".systemLarge"], "k" => [".accessoryRectangular", ".accessoryCircular", ".accessoryInline"] }
    defs = premium.map do |p|
      fam = p["sizes"].chars.flat_map { |c| sizes.fetch(c) }.join(", ")
      "    PremiumDef(key: #{p["key"].to_json}, name: #{p["name"].to_json}, symbol: #{p["symbol"].to_json}, tint: 0x#{p["tint"].delete("#").upcase}, blurb: #{p["blurb"].to_json}, empty: #{p["empty"].to_json}, action: #{p["action"].to_json}, hidden: #{p["private"] ? "true" : "false"}, families: [#{fam}]),"
    end.join("\n")
    # Trimmed from the iPhone widget gallery (Jan 2, 2027) to cut clutter while keeping all in-app widgets and
    # core plugins intact (remove any key here to restore it to the iPhone picker on the next TestFlight build).
    ios_trim = %w[
      pdf scan buddy atmosphere sleep-studio cookedpt spinners kit-video-editor
      goals-savings goals-reading goals-fitness goals-okrs goals-milestones goals-bucket goals-deadlines goals-wheel
      ww1 civilwar koreanwar vietnamwar
      arise-tips para-team
    ]
    mine = premium.each_index.reject { |i| premium[i]["own"] || ios_trim.include?(premium[i]["key"]) }
    abort "more than 100 premium widgets: nest the sets once more" if mine.length > 100
    sets = mine.each_slice(10).to_a
    made = mine.map { |i| "struct PremiumW#{i}: Widget { var body: some WidgetConfiguration { premiumConfig(#{i}) } }" }
    made += sets.each_with_index.map { |s, n| "struct PremiumSet#{n}: WidgetBundle {\n    var body: some Widget {\n#{s.map { |i| "        PremiumW#{i}()" }.join("\n")}\n    }\n}" }
    made << "struct DuoPremiumWidgets: WidgetBundle {\n    var body: some Widget {\n#{sets.each_index.map { |n| "        PremiumSet#{n}().body" }.join("\n")}\n    }\n}"
    src += "\n" + File.read(File.join(root, "native/widget-extension/DuoPremium.swift")).sub("__PREMIUM_DEFS__") { defs }.sub("__PREMIUM_WIDGETS__") { made.join("\n") }
  end
  # The food and fitness widgets (Food, Workouts, Water, Food Stats, Fitness Stats; Dec 13, 2026) come with them too.
  src += "\n" + File.read(File.join(root, "native/widget-extension/DuoFit.swift")) if widgets.any? { |w| designs.(w) }
  # Accountability, Chores and Sleep (Dec 13, 2026) come with them too; one bundle body holds at most 10 entries,
  # and the To Do app's list makes 9 with these (7 here and the focus timer's Live Activity, plus this one).
  src += "\n" + File.read(File.join(root, "native/widget-extension/DuoLife.swift")) if widgets.any? { |w| designs.(w) }
  # The full-screen quick launch widgets (Dec 20, 2026; iOS 27's extra-large portrait size). With them the To Do
  # app's bundle body has 10 entries, the most one can hold: anything new goes into one of these bundles.
  src += "\n" + File.read(File.join(root, "native/widget-extension/DuoLaunch.swift")) if widgets.any? { |w| designs.(w) }
  # Arise Intelligence's Control Center button opens the app through this intent, built into the extension too
  # (its imports are already at the top of AriseWidgets.swift; the app-only part, which hands the link to Capacitor, is left out).
  src += "\n" + File.read(File.join(root, "native/arise-intents/AriseOpenIntent.swift")).gsub(/^import .*$/, "").gsub("#if canImport(Capacitor)", "#if false") if widgets.any? { |w| designs.(w) }
  src = src.sub("__WIDGETS__", JSON.generate(widgets)).sub("__TINT__", tint || "ff5a1f").sub("__STRUCTS__", structs).sub("__BUNDLE__", bundle)
else
  # An app's own widgets (Arise Notes): used as they are.
  src = File.read(File.join(root, own))
end

ios_dir = File.dirname(project_path)
dir = File.join(ios_dir, "AriseWidgets")
FileUtils.mkdir_p(dir)
File.write(File.join(dir, "AriseWidgets.swift"), src)
File.write(File.join(dir, "Info.plist"), <<~PLIST)
  <?xml version="1.0" encoding="UTF-8"?>
  <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
  <plist version="1.0"><dict>
    <key>CFBundleDevelopmentRegion</key><string>$(DEVELOPMENT_LANGUAGE)</string>
    <key>CFBundleDisplayName</key><string>Widgets</string>
    <key>CFBundleExecutable</key><string>$(EXECUTABLE_NAME)</string>
    <key>CFBundleIdentifier</key><string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
    <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
    <key>CFBundleName</key><string>$(PRODUCT_NAME)</string>
    <key>CFBundlePackageType</key><string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
    <key>CFBundleShortVersionString</key><string>$(MARKETING_VERSION)</string>
    <key>CFBundleVersion</key><string>#{ENV["BUILD_NUMBER"] || "$(CURRENT_PROJECT_VERSION)"}</string>
    <key>NSExtension</key><dict><key>NSExtensionPointIdentifier</key><string>com.apple.widgetkit-extension</string></dict>
  </dict></plist>
PLIST
File.write(File.join(dir, "AriseWidgets.entitlements"), <<~PLIST)
  <?xml version="1.0" encoding="UTF-8"?>
  <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
  <plist version="1.0"><dict>
    <key>com.apple.security.application-groups</key><array><string>group.#{host}</string></array>
  </dict></plist>
PLIST

proj = Xcodeproj::Project.open(project_path)
app = proj.targets.find { |t| t.name == "App" } or abort "no App target"
abort "AriseWidgets is already in the project" if proj.targets.any? { |t| t.name == "AriseWidgets" }

ext = proj.new_target(:app_extension, "AriseWidgets", :ios, "17.0")
group = proj.main_group.new_group("AriseWidgets", "AriseWidgets")
swift = group.new_file("AriseWidgets.swift")
group.new_file("Info.plist")
group.new_file("AriseWidgets.entitlements")
ext.add_file_references([swift])

app_cfg = app.build_configurations.first.build_settings
ext.build_configurations.each do |c|
  s = c.build_settings
  s["PRODUCT_BUNDLE_IDENTIFIER"] = "#{host}.widgets"
  s["PRODUCT_NAME"] = "$(TARGET_NAME)"
  s["INFOPLIST_FILE"] = "AriseWidgets/Info.plist"
  s["CODE_SIGN_ENTITLEMENTS"] = "AriseWidgets/AriseWidgets.entitlements"
  s["SWIFT_VERSION"] = "5.0"
  s["TARGETED_DEVICE_FAMILY"] = "1,2"
  s["IPHONEOS_DEPLOYMENT_TARGET"] = "17.0"
  s["SKIP_INSTALL"] = "YES"
  s["MARKETING_VERSION"] = app_cfg["MARKETING_VERSION"] || "1.0"
  s["CURRENT_PROJECT_VERSION"] = app_cfg["CURRENT_PROJECT_VERSION"] || "1"
  s["LD_RUNPATH_SEARCH_PATHS"] = ["$(inherited)", "@executable_path/Frameworks", "@executable_path/../../Frameworks"]
  s["GENERATE_INFOPLIST_FILE"] = "NO"
end

# Arise Intelligence through Siri, Spotlight, the Action Button and Shortcuts: its App Intents go in the app itself.
if own.empty? && widgets.any? { |w| w[0].to_s.end_with?(".designs") }
  app_dir = File.join(ios_dir, "App")
  app_group = proj.main_group.children.find { |g| g.respond_to?(:path) && g.path == "App" } || proj.main_group["App"]
  abort "no App group" unless app_group
  refs = %w[AriseOpenIntent.swift AriseShortcuts.swift AriseKindleIntents.swift].map do |f|
    FileUtils.cp(File.join(root, "native/arise-intents", f), File.join(app_dir, f))
    app_group.files.find { |r| r.path == f } || app_group.new_file(f)
  end
  app.add_file_references(refs)
  puts "Added Arise Intelligence's App Intents to the app"
end

app.add_dependency(ext)
embed = app.new_copy_files_build_phase("Embed Foundation Extensions")
embed.symbol_dst_subfolder_spec = :plug_ins
build_file = embed.add_file_reference(ext.product_reference, true)
build_file.settings = { "ATTRIBUTES" => ["RemoveHeadersOnCopy"] }

if ENV["SIGN_TEAM"]
  signing = lambda do |target, profile, entitlements|
    target.build_configurations.each do |c|
      next unless c.name == "Release"
      c.build_settings["CODE_SIGN_STYLE"] = "Manual"
      c.build_settings["DEVELOPMENT_TEAM"] = ENV["SIGN_TEAM"]
      c.build_settings["CODE_SIGN_IDENTITY"] = "Apple Distribution"
      c.build_settings["PROVISIONING_PROFILE_SPECIFIER"] = profile
      c.build_settings["CODE_SIGN_ENTITLEMENTS"] = entitlements if entitlements
    end
  end
  signing.call(app, ENV.fetch("APP_PROFILE"), ENV["APP_ENTITLEMENTS"])
  signing.call(ext, ENV.fetch("WIDGET_PROFILE"), "AriseWidgets/AriseWidgets.entitlements")
end

proj.save
puts "Added AriseWidgets (#{host}.widgets) with #{widgets.length * 2} widgets"
