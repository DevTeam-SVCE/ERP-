// react-native-reanimated: the screens only use Animated.View with entering
// animations (FadeIn, FadeInUp ...). Rendered as plain views; no animation.
import { forwardRef } from "react";
import { View, Text, ScrollView, Image } from "react-native";

const strip = (C) => forwardRef(({ entering, exiting, layout, ...p }, ref) => <C ref={ref} {...p} />);
const chain = () => {
  const o = {};
  ["duration", "delay", "springify", "damping", "stiffness", "easing", "withInitialValues", "mass"].forEach((k) => { o[k] = () => o; });
  return o;
};
const anim = new Proxy({}, { get: () => chain() });

export const FadeIn = anim.FadeIn, FadeInUp = anim.FadeInUp, FadeInDown = anim.FadeInDown, FadeOut = anim.FadeOut,
  FadeOutUp = anim.FadeOutUp, FadeOutDown = anim.FadeOutDown, SlideInRight = anim.SlideInRight, Layout = anim.Layout,
  ZoomIn = anim.ZoomIn, LinearTransition = anim.LinearTransition;

export const useSharedValue = (v) => ({ value: v });
export const useAnimatedStyle = (fn) => { try { return fn(); } catch { return {}; } };
export const withTiming = (v) => v, withSpring = (v) => v, withDelay = (_d, v) => v, withRepeat = (v) => v, withSequence = (...v) => v[v.length - 1];
export const Easing = new Proxy({}, { get: () => () => (t) => t });
export const runOnJS = (fn) => fn;
export const interpolate = (_v, _i, out) => out[0];

const Animated = { View: strip(View), Text: strip(Text), ScrollView: strip(ScrollView), Image: strip(Image), createAnimatedComponent: strip };
export default Animated;
