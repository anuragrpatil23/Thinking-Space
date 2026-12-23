import { SelectFieldBlock, SettingsGroupBlock, SettingsRowBlock } from '@/components/kit/UIKit'
import { useTabSettingsBlock } from '@/components/kit/DataKit'
import { TabMailLabelFieldBlock } from '@/components/kit/ServiceKit'
import { CHOICES, TAB } from './statementsBlock'

export default function StatementsSettingsOrch() {
  const [choices, setChoices] = useTabSettingsBlock(TAB, CHOICES)
  return (
    <SettingsGroupBlock heading="Statements">
      <SettingsRowBlock
        label="Bring in mail from"
        description="A label of yours. Its attachments come in when you press the button under Files."
        control={<TabMailLabelFieldBlock tab={TAB} value={choices.label} onChange={label => setChoices({ label })} />}
      />
      <SettingsRowBlock
        label="Numbers in a workbook"
        description="How large amounts are grouped."
        control={(
          <SelectFieldBlock
            value={choices.grouping}
            onChange={grouping => setChoices({ grouping })}
            options={[{ value: 'region', label: '1,234,567.00' }, { value: 'indian', label: '12,34,567.00' }]}
          />
        )}
      />
    </SettingsGroupBlock>
  )
}
