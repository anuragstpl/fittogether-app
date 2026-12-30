#!/usr/bin/env ruby
# App Store settings for the generated Xcode project: team, iPhone only, portrait,
# Sign in with Apple, and the frameworks the mobilekit plugin uses.
# Run after `tauri ios init`, then regenerate with xcodegen:
#
#   npm run ios:init
#
require 'yaml'
require 'json'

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

File.write(path, spec.to_yaml)
puts "App Store settings and Sign in with Apple added to #{name}"
