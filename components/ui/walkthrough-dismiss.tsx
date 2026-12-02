'use client';

import { Button as AriaButton, type ButtonProps } from 'react-aria-components';
import X from 'blode-icons-react/icons/x';

export function WalkthroughDismiss({ onPress }: Pick<ButtonProps, 'onPress'>) {
  return (
    <AriaButton
      aria-label="Dismiss walkthrough hint"
      className="walkthrough-dismiss"
      onPress={onPress}
    >
      <X aria-hidden size={12} />
    </AriaButton>
  );
}
