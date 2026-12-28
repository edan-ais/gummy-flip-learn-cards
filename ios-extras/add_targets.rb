# Adds the widget extension, the App Clip and the widget bridge to the Capacitor-generated Xcode project.
require 'xcodeproj'
team = ENV['TEAM_ID'].to_s
proj = Xcodeproj::Project.open('ios/App/App.xcodeproj')
app = proj.targets.find { |t| t.name == 'App' } or abort 'no App target'

# 1) Bridge + entitlements in the app
appgrp = proj.main_group['App'] or abort 'no App group'
ref = appgrp.new_file('MainViewController.swift')
app.source_build_phase.add_file_reference(ref)
intents = appgrp.new_file('StudyLambIntents.swift')
app.source_build_phase.add_file_reference(intents)
growth = appgrp.new_file('StudyLambGrowthPlugin.swift')
app.source_build_phase.add_file_reference(growth)

# Creator tracking SDKs, added as Swift packages next to the CocoaPods dependencies.
[['https://github.com/GoMarketMe/gomarketme-swift.git', '6.0.2', 'GoMarketMe'],
 ['https://github.com/SideShiftApp/sideshift-ios-sdk.git', '0.1.0', 'SideShift']].each do |url, version, product|
  pkg = proj.new(Xcodeproj::Project::Object::XCRemoteSwiftPackageReference)
  pkg.repositoryURL = url
  pkg.requirement = { 'kind' => 'exactVersion', 'version' => version }
  proj.root_object.package_references << pkg
  dep = proj.new(Xcodeproj::Project::Object::XCSwiftPackageProductDependency)
  dep.package = pkg
  dep.product_name = product
  app.package_product_dependencies << dep
  linked = proj.new(Xcodeproj::Project::Object::PBXBuildFile)
  linked.product_ref = dep
  app.frameworks_build_phase.files << linked
end

appgrp.new_file('App.entitlements')
app.build_configurations.each { |c| c.build_settings['CODE_SIGN_ENTITLEMENTS'] = 'App/App.entitlements' }

# Layered Liquid Glass app icon (Icon Composer bundle). The old flat AppIcon set stays in the catalog, unused by the app.
icon = appgrp.new_file('StudyLambIcon.icon')
icon.last_known_file_type = 'folder.iconcomposer.icon'
app.resources_build_phase.add_file_reference(icon)
app.build_configurations.each { |c| c.build_settings['ASSETCATALOG_COMPILER_APPICON_NAME'] = 'StudyLambIcon' }

def common(t, bundle, plist, ent, team)
  t.build_configurations.each do |c|
    s = c.build_settings
    s['PRODUCT_BUNDLE_IDENTIFIER'] = bundle
    s['INFOPLIST_FILE'] = plist
    s['CODE_SIGN_ENTITLEMENTS'] = ent
    s['SWIFT_VERSION'] = '5.0'
    s['TARGETED_DEVICE_FAMILY'] = '1,2'
    s['IPHONEOS_DEPLOYMENT_TARGET'] = '15.0'
    s['MARKETING_VERSION'] = '1.0.1'
    s['CURRENT_PROJECT_VERSION'] = '1'
    s['CODE_SIGN_STYLE'] = 'Automatic'
    s['DEVELOPMENT_TEAM'] = team unless team.empty?
    s['GENERATE_INFOPLIST_FILE'] = 'NO'
    s['PRODUCT_NAME'] = '$(TARGET_NAME)'
    s['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks']
  end
end

def add_sources(proj, t, folder, swift)
  g = proj.main_group.new_group(folder, "../../ios-extras/#{folder}")
  t.source_build_phase.add_file_reference(g.new_file(swift))
  t.resources_build_phase.add_file_reference(g.new_file('Assets.xcassets'))
  g.new_file('Info.plist')
  g
end

# 2) Widgets
w = proj.new_target(:app_extension, 'StudyLambWidgets', :ios, '15.0')
add_sources(proj, w, 'Widgets', 'StudyLambWidgets.swift')
common(w, 'com.waiwiser.studylamb.widgets', '../../ios-extras/Widgets/Info.plist', '../../ios-extras/Widgets/Widgets.entitlements', team)
w.build_configurations.each { |c| c.build_settings['SKIP_INSTALL'] = 'YES' }

# 3) App Clip
k = proj.new_target(:application, 'StudyLambClip', :ios, '15.0')
k.product_type = 'com.apple.product-type.application.on-demand-install-capable'
add_sources(proj, k, 'Clip', 'StudyLambClip.swift')
common(k, 'com.waiwiser.studylamb.Clip', '../../ios-extras/Clip/Info.plist', '../../ios-extras/Clip/Clip.entitlements', team)
k.build_configurations.each do |c|
  c.build_settings['ASSETCATALOG_COMPILER_APPICON_NAME'] = 'AppIcon'
  c.build_settings['SKIP_INSTALL'] = 'YES'
end

# 4) Embed both in the app
app.add_dependency(w)
app.add_dependency(k)
ext = app.new_copy_files_build_phase('Embed Foundation Extensions')
ext.dst_subfolder_spec = '13'
bf = ext.add_file_reference(w.product_reference, true)
bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
clip = app.new_copy_files_build_phase('Embed App Clips')
clip.dst_subfolder_spec = '16'
clip.dst_path = '$(CONTENTS_FOLDER_PATH)/AppClips'
bf2 = clip.add_file_reference(k.product_reference, true)
bf2.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }

proj.save
puts 'targets added: ' + proj.targets.map(&:name).join(', ')
