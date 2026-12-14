<?php
/**
 * SeparatorField — display-only divider between fields.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes\Free;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\FieldTypes\AbstractFieldType;
defined( 'ABSPATH' ) || exit;
final class SeparatorField extends AbstractFieldType {
	public function type(): string {
		return 'separator';
	}
	public function label(): string {
		return __( 'Separator / divider', 'blakol-configurator' );
	}
	public function category(): string {
		return 'basic';
	}
	public function supports(): array {
		return [];
	}
	public function default_config(): array {
		return [
			'label'   => '',
			'variant' => 'line',
			'class'   => '',
		];
	}
	public function render( Field $field, $value, array $context ): string {
		unset( $value, $context );
		$config  = $field->config();
		$variant = ( isset( $config['variant'] ) && 'space' === $config['variant'] ) ? 'space' : 'line';
		$label   = isset( $config['label'] ) ? (string) $config['label'] : '';
		$extra   = isset( $config['class'] ) ? self::sanitize_class_list( (string) $config['class'] ) : '';
		$classes = 'blakol-cfw-form__separator blakol-cfw-form__separator--' . $variant;
		if ( '' !== $label ) {
			$classes .= ' blakol-cfw-form__separator--labelled';
		}
		if ( '' !== $extra ) {
			$classes .= ' ' . $extra;
		}
		$inner = '';
		if ( 'line' === $variant ) {
			$inner .= '<hr class="blakol-cfw-form__separator-rule" />';
		}
		if ( '' !== $label ) {
			$inner .= sprintf(
				'<span class="blakol-cfw-form__separator-label">%s</span>',
				esc_html( $label )
			);
		}
		$hidden = ( 'space' === $variant && '' === $label ) ? ' aria-hidden="true"' : '';
		return sprintf(
			'<div class="blakol-cfw-form__field blakol-cfw-form__field--separator" data-field-key="%s"><div class="%s"%s>%s</div></div>',
			esc_attr( $field->field_key() ),
			esc_attr( $classes ),
			$hidden,
			$inner
		);
	}
	public function validate( $value, Field $field ) {
		unset( $value, $field );
		return true;
	}
	public function sanitize( $value, Field $field ) {
		unset( $value, $field );
		return '';
	}
	public function cart_display( $value, Field $field ): string {
		unset( $value, $field );
		return '';
	}
}
