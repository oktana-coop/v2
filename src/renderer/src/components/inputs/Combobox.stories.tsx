import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';

import {
  Combobox,
  ComboboxDescription,
  ComboboxLabel,
  ComboboxOption,
} from './Combobox';

const meta: Meta<typeof Combobox> = {
  title: 'inputs/Combobox',
  component: Combobox,
  parameters: {
    layout: 'centered',
  },
};

type Story = StoryObj<typeof Combobox>;

type Fruit = { name: string; season?: string };

const FruitCombobox = ({
  fruits,
  disabled,
  invalid,
}: {
  fruits: Fruit[];
  disabled?: boolean;
  invalid?: boolean;
}) => {
  const [selectedFruit, setSelectedFruit] = useState<Fruit | null>(null);

  return (
    <div className="w-80">
      <Combobox<Fruit | null>
        aria-label="Fruit"
        placeholder="Search fruits&hellip;"
        immediate
        disabled={disabled}
        invalid={invalid}
        options={fruits}
        value={selectedFruit}
        by="name"
        displayValue={(fruit) => fruit?.name}
        onChange={setSelectedFruit}
      >
        {(fruit) => (
          <ComboboxOption value={fruit}>
            <ComboboxLabel>{fruit.name}</ComboboxLabel>
            {fruit.season && (
              <ComboboxDescription>{fruit.season}</ComboboxDescription>
            )}
          </ComboboxOption>
        )}
      </Combobox>
    </div>
  );
};

const fewFruits: Fruit[] = [
  { name: 'Apple' },
  { name: 'Cherry', season: 'Summer only' },
  { name: 'Pineapple' },
  { name: 'Quince', season: 'Autumn only' },
];

const manyFruits: Fruit[] = Array.from({ length: 2000 }, (_, index) => ({
  name: `Apple ${index + 1}`,
}));

export const Default: Story = {
  render: () => <FruitCombobox fruits={fewFruits} />,
};

export const ManyOptions: Story = {
  render: () => <FruitCombobox fruits={manyFruits} />,
};

export const Disabled: Story = {
  render: () => <FruitCombobox fruits={fewFruits} disabled />,
};

export const Error: Story = {
  render: () => <FruitCombobox fruits={fewFruits} invalid />,
};

export default meta;
