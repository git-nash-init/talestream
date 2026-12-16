"use client";
import { Component, type ComponentProps, type ReactNode } from "react";
import Lottie from "../Lottie";

/**
 * <Lottie> that can never take a screen down: if the animation file is missing or the lottie
 * runtime fails to load, it renders nothing (the surrounding UI is designed to work without it).
 */
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    /* swallow: purely decorative state indicator */
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function SafeLottie(props: ComponentProps<typeof Lottie>) {
  return (
    <Boundary>
      <Lottie {...props} />
    </Boundary>
  );
}
