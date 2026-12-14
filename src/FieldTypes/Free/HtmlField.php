<?php
/**
 * HtmlField — display-only static HTML / heading / paragraph block.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes\Free;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\FieldTypes\AbstractFieldType;
defined( 'ABSPATH' ) || exit;
final class HtmlField extends AbstractFieldType {
	public function type(): string {
		return 'html';
	}
	public function label(): string {
		return __( 'HTML / heading / paragraph', 'blakol-configurator' );
	}
	public function category(): string {
		return 'basic';
	}
	public function supports(): array {
		return [];
	}
	public function default_config(): array {
		return [
			'content' => '',
		];
	}
	public function render( Field $field, $value, array $context ): string {
		unset( $value, $context );
		$content = (string) ( $field->config()['content'] ?? '' );
		if ( '' === $content ) {
			return '';
		}
		return sprintf(
			'<div class="blakol-cfw-form__html">%s</div>',
			wp_kses_post( $content )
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
