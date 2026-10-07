// Type declarations for Three.js JSX elements
// This file extends the JSX namespace to include Three.js intrinsic elements, allowing for the use of Three.js components in JSX syntax within a TypeScript project.
import * as THREE from 'three';

declare namespace JSX {
  interface IntrinsicElements extends THREE.JSX.IntrinsicElements {}
}