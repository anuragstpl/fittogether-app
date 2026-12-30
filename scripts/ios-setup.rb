#!/usr/bin/env ruby
# App Store settings for the generated Xcode project: team, iPhone only, portrait,
# Sign in with Apple, and the frameworks the mobilekit plugin uses.
# Run after `tauri ios init`, then regenerate with xcodegen:
#
#   npm run ios:init
#
require 'yaml'
require 'json'
require 'fileutils'

path = ARGV[0] || File.join(__dir__, '..', 'src-tauri', 'gen', 'apple', 'project.yml')
spec = YAML.load_file(path)

name, target = spec['targets'].find { |_, t| t['type'] == 'application' }
abort "no application target in #{path}" unless target

target['settings'] ||= {}
target['settings']['base'] ||= {}
target['settings']['base']['TARGETED_DEVICE_FAMILY'] = '1'
target['settings']['base']['DEVELOPMENT_TEAM'] = 'TWNT2B8W54'
target['info'] ||= {}
target['info']['properties'] ||= {}
target['info']['properties']['ITSAppUsesNonExemptEncryption'] = false
target['info']['properties']['UISupportedInterfaceOrientations'] = ['UIInterfaceOrientationPortrait']

ent = File.join(__dir__, '..', 'src-tauri', 'ios-entitlements.json')
if File.exist?(ent)
  target['entitlements'] ||= {}
  target['entitlements']['path'] ||= "#{name}_iOS/#{name}_iOS.entitlements"
  target['entitlements']['properties'] = (target['entitlements']['properties'] || {}).merge(JSON.parse(File.read(ent)))
end

target['dependencies'] ||= []
%w[AuthenticationServices.framework CoreMotion.framework StoreKit.framework].each do |fw|
  dep = { 'sdk' => fw }
  target['dependencies'] << dep unless target['dependencies'].include?(dep)
end

# Firebase Analytics (usage stats): the Swift package goes in the app target (the mobilekit
# plugin reaches it through the Objective-C runtime) and its config file in the app bundle.
# Firebase's two prebuilt static frameworks are force-loaded so their classes and categories
# are linked even though nothing names them. (-ObjC would do that too, but it also loads the
# Tauri Swift objects that each plugin carries in libapp.a, which then clash.)
spec['packages'] ||= {}
spec['packages']['Firebase'] = { 'url' => 'https://github.com/firebase/firebase-ios-sdk', 'from' => '13.3.0' }
%w[FirebaseCore FirebaseAnalyticsCore].each do |product|
  dep = { 'package' => 'Firebase', 'product' => product }
  target['dependencies'] << dep unless target['dependencies'].include?(dep)
end
fb = File.join(__dir__, '..', 'src-tauri', 'firebase', 'GoogleService-Info.plist')
if File.exist?(fb)
  FileUtils.cp(fb, File.join(File.dirname(path), 'GoogleService-Info.plist'))
  target['sources'] ||= []
  res = { 'path' => 'GoogleService-Info.plist', 'buildPhase' => 'resources' }
  target['sources'] << res unless target['sources'].include?(res)
end
flags = Array(target['settings']['base']['OTHER_LDFLAGS'] || ['$(inherited)'])
flags = flags.flat_map { |f| f.to_s.split(' ') } - ['-ObjC']
%w[FirebaseAnalytics GoogleAppMeasurement].each do |fw|
  flag = "-Wl,-force_load,$(BUILT_PRODUCTS_DIR)/#{fw}.framework/#{fw}"
  flags << flag unless flags.include?(flag)
end
target['settings']['base']['OTHER_LDFLAGS'] = flags.join(' ')

File.write(path, spec.to_yaml)
puts "App Store settings and Sign in with Apple added to #{name}"
