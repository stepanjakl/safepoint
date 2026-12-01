'use client';

import { createContext } from 'react';

export const anchorOf = (id: string) => `definition-${id}`;
export const CardAnchor = createContext(anchorOf);
