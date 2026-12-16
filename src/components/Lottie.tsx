// Shared entry point for Lottie animations: <Lottie name="equalizer" /> plays /public/lottie/<name>.json.
// The implementation handles lottie-react's v2/v3 API differences, caches JSON, respects
// prefers-reduced-motion and never throws.
export { default } from "./SeeAll/SafeLottie";
