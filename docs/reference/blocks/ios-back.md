# Back on the iPhone: the left edge and the dock's button

**Open when:** touching the edge swipe, what Back leads to, or a page that is stepped into on the iPhone.

The rule is in [IOS-NATIVE-CHROME.md](../../contracts/IOS-NATIVE-CHROME.md); the bars themselves are in [ios-chrome.md](ios-chrome.md).

- **Native owns the left-edge swipe**: the web's edge-swipe drawer handler stands down on ALL native-chrome surfaces (`useNativeTopChrome` guard in App.tsx), and the Swift `UIScreenEdgePanGestureRecognizer` needs a `shouldRecognizeSimultaneouslyWith → true` delegate or WKWebView's internal scroll recognizers win the race and it never fires over web content.
- **What the left edge does** (2026-12-25): the shell counts the steps back (`useNativeBackHandlerBlock`), and the edge and the dock's Back are one path (`invokeNativeBackHandlerBlock`). First what lies over the page closes, as by Escape; then the top step. A step may answer `false`: the address stays and the steps are counted again. A drawing being edited is such a step, and its Back is Done, which stays when the save failed. A note begun with `+`, or today's from its card on Home, leads back to the tab it was asked for in; one come to by the drawer or a tab card has no step, and the edge opens the drawer. The iPad has no steps, except in a window as narrow as a phone. The recognizer takes every touch but a pencil's, so a stroke from the paper's edge is a stroke. A page that turns by swiping gives the edge itself to Back and turns everywhere else, as before.
