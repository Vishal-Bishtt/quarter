import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

export const EASE_SMOOTH = 'power3.out';
export const EASE_EXIT = 'power3.inOut';

export { gsap, useGSAP };
