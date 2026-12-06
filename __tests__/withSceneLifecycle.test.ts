// eslint-disable-next-line @typescript-eslint/no-var-requires
const { transformAppDelegate, addSceneManifest, SCENE_DELEGATE_SWIFT } = require('../plugins/withSceneLifecycle');

// The window-creation block Expo SDK 54's prebuild template generates.
const SDK54_APP_DELEGATE = `
public class AppDelegate: ExpoAppDelegate {
  var window: UIWindow?

  var reactNativeDelegate: ExpoReactNativeFactoryDelegate?
  var reactNativeFactory: RCTReactNativeFactory?

  public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let delegate = ReactNativeDelegate()
    let factory = ExpoReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory
    bindReactNativeFactory(factory)

#if os(iOS) || os(tvOS)
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
#endif

    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}
`;

describe('transformAppDelegate', () => {
  const out = transformAppDelegate(SDK54_APP_DELEGATE);

  it('no longer creates its own window (iOS 27 requires the scene to own it)', () => {
    expect(out).not.toContain('UIWindow(frame:');
    expect(out).not.toContain('factory.startReactNative(');
  });

  it('still starts React Native at launch, so background launches run JS', () => {
    expect(out).toContain('factory.rootViewFactory.view(withModuleName: "main"');
    expect(out).toContain('launchOptions: launchOptions');
    expect(out).toContain('var rootViewController: UIViewController?');
    expect(out).toContain('delegate.setRootView(rootView, toRootViewController: controller)');
  });

  it('is idempotent', () => {
    expect(transformAppDelegate(out)).toBe(out);
  });

  it('fails loudly if the template changed', () => {
    expect(() => transformAppDelegate('class AppDelegate {}')).toThrow(/withSceneLifecycle/);
  });
});

describe('addSceneManifest', () => {
  it('declares a single window scene handled by SceneDelegate', () => {
    const plist = addSceneManifest({ CFBundleName: 'TuneUp' });
    expect(plist.CFBundleName).toBe('TuneUp');
    expect(plist.UIApplicationSceneManifest).toEqual({
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default Configuration',
            UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
          },
        ],
      },
    });
  });
});

describe('SCENE_DELEGATE_SWIFT', () => {
  it('builds the window from the scene and reuses the app delegate root controller', () => {
    expect(SCENE_DELEGATE_SWIFT).toContain('class SceneDelegate: UIResponder, UIWindowSceneDelegate');
    expect(SCENE_DELEGATE_SWIFT).toContain('UIWindow(windowScene: windowScene)');
    expect(SCENE_DELEGATE_SWIFT).toContain('appDelegate.rootViewController');
    expect(SCENE_DELEGATE_SWIFT).toContain('appDelegate.window = window');
  });

  it('forwards opened links to React Native (app delegate URL callbacks stop under scenes)', () => {
    expect(SCENE_DELEGATE_SWIFT).toContain('openURLContexts');
    expect(SCENE_DELEGATE_SWIFT).toContain('connectionOptions.urlContexts');
    expect(SCENE_DELEGATE_SWIFT).toContain('RCTLinkingManager.application');
    expect(SCENE_DELEGATE_SWIFT).toContain('continue userActivity');
  });
});
