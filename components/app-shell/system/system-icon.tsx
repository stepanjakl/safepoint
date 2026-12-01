'use client';

import type { AriaAttributes, ComponentType } from 'react';
import BarcodeFilled from 'blode-icons-react/icons/barcode-filled';
import BookFilled from 'blode-icons-react/icons/book-filled';
import Box2Filled from 'blode-icons-react/icons/box-2-filled';
import Chart2Filled from 'blode-icons-react/icons/chart-2-filled';
import ChatBubble7Filled from 'blode-icons-react/icons/chat-bubble-7-filled';
import ChecklistFilled from 'blode-icons-react/icons/checklist-filled';
import ContactsFilled from 'blode-icons-react/icons/contacts-filled';
import CreditCard1Filled from 'blode-icons-react/icons/credit-card-1-filled';
import Email1Filled from 'blode-icons-react/icons/email-1-filled';
import LawFilled from 'blode-icons-react/icons/law-filled';
import MegaphoneFilled from 'blode-icons-react/icons/megaphone-filled';
import ReceiptBillFilled from 'blode-icons-react/icons/receipt-bill-filled';
import ShoppingBag1Filled from 'blode-icons-react/icons/shopping-bag-1-filled';
import Store1Filled from 'blode-icons-react/icons/store-1-filled';
import TableFilled from 'blode-icons-react/icons/table-filled';
import TagFilled from 'blode-icons-react/icons/tag-filled';
import TruckFilled from 'blode-icons-react/icons/truck-filled';
import type { IconKey } from '@/lib/shell/system-links';

type SystemIconComponent = ComponentType<Pick<AriaAttributes, 'aria-hidden'>>;

type IconSet = Record<IconKey, SystemIconComponent>;

const ICONS: IconSet = {
  brief: MegaphoneFilled,
  catalogue: BookFilled,
  shortlist: ChecklistFilled,
  forecast: Chart2Filled,
  supply: Box2Filled,
  supplier: ReceiptBillFilled,
  channel: ShoppingBag1Filled,
  note: ChatBubble7Filled,
  policy: LawFilled,
  storefront: Store1Filled,
  pricebook: TagFilled,
  labels: BarcodeFilled,
  portal: TruckFilled,
  queue: Email1Filled,
  identity: ContactsFilled,
  billing: CreditCard1Filled,
  sheet: TableFilled,
};

export function SystemIcon({ icon }: { icon: IconKey }) {
  const Component = ICONS[icon] ?? ICONS.note;
  return <Component aria-hidden="true" />;
}
