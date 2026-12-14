<?php
/**
 * CheckboxGroupField — multi-select checkbox group (array value).
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes\Free;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\FieldTypes\AbstractFieldType;
use Blakol\Configurator\FieldTypes\Concerns\HasOptions;
use WP_Error;
defined( 'ABSPATH' ) || exit;
final class CheckboxGroupField extends AbstractFieldType {
	use HasOptions;
	public function type(): string {
		return 'checkbox_group';
	}
	public function label(): string {
		return __( 'Checkbox group', 'blakol-configurator' );
	}
	public function category(): string {
		return 'selection';
	}
	public function default_config(): array {
		return [
			'options' => [],
			'default' => [],
			'layout'  => 'rows',
		];
	}
	public const LAYOUTS = [ 'rows', 'inline' ];
	public function render( Field $field, $value, array $context ): string {
		unset( $context );
		$config   = $field->config();
		$options  = self::normalize_options( $config['options'] ?? [] );
		$selected = self::to_value_array( $value );
		$name     = 'blakol_cfw_field[' . $field->field_key() . '][]';
		$layout      = isset( $config['layout'] ) ? (string) $config['layout'] : 'rows';
		$group_class = 'inline' === $layout
			? 'blakol-cfw-form__checkbox-group blakol-cfw-form__checkbox-group--inline'
			: 'blakol-cfw-form__checkbox-group';
		$items = '';
		foreach ( $options as $index => $option ) {
			$input_id = 'blakol-cfw-field-' . $field->field_key() . '-' . $index;
			$items   .= sprintf(
				'<label class="blakol-cfw-form__checkbox"><input type="checkbox" name="%s" id="%s" value="%s" %s /> <span>%s</span></label>',
				esc_attr( $name ),
				esc_attr( $input_id ),
				esc_attr( $option['value'] ),
				in_array( (string) $option['value'], $selected, true ) ? 'checked="checked"' : '',
				esc_html( $option['label'] )
			);
		}
		return sprintf(
			'<fieldset class="%s">%s</fieldset>',
			esc_attr( $group_class ),
			$items
		);
	}
	public function validate( $value, Field $field ) {
		$selected = self::to_value_array( $value );
		if ( $field->is_required() && 0 === count( $selected ) ) {
			return new WP_Error(
				'blakol_cfw_field_required',
				sprintf(
					/* translators: %s: field label */
					__( '%s is required.', 'blakol-configurator' ),
					self::field_name( $field )
				)
			);
		}
		$allowed = self::option_values( $field->config()['options'] ?? [] );
		foreach ( $selected as $val ) {
			if ( ! in_array( $val, $allowed, true ) ) {
				return new WP_Error(
					'blakol_cfw_field_invalid_option',
					sprintf(
						/* translators: %s: field label */
						__( '%s contains an invalid choice.', 'blakol-configurator' ),
						self::field_name( $field )
					)
				);
			}
		}
		return true;
	}
	public function sanitize( $value, Field $field ) {
		$allowed  = self::option_values( $field->config()['options'] ?? [] );
		$selected = self::to_value_array( $value );
		return array_values(
			array_unique(
				array_filter(
					$selected,
					static function ( string $val ) use ( $allowed ): bool {
						return in_array( $val, $allowed, true );
					}
				)
			)
		);
	}
	public function cart_display( $value, Field $field ): string {
		$options = $field->config()['options'] ?? [];
		$labels  = array_map(
			static function ( string $val ) use ( $options ): string {
				return self::option_label( $options, $val );
			},
			self::to_value_array( $value )
		);
		return implode( ', ', $labels );
	}
	private static function to_value_array( $value ): array {
		if ( is_array( $value ) ) {
			$flat = [];
			foreach ( $value as $item ) {
				if ( is_scalar( $item ) ) {
					$flat[] = (string) $item;
				}
			}
			return $flat;
		}
		if ( is_scalar( $value ) && '' !== (string) $value ) {
			return [ (string) $value ];
		}
		return [];
	}
}
