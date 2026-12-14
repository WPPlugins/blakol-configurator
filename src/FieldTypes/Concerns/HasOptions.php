<?php
/**
 * Shared option list handling for choice fields.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes\Concerns;
defined( 'ABSPATH' ) || exit;
trait HasOptions {
	protected static function normalize_options( $options ): array {
		if ( ! is_array( $options ) ) {
			return [];
		}
		$normalized = [];
		foreach ( $options as $key => $option ) {
			if ( is_array( $option ) && isset( $option['value'] ) ) {
				$normalized[] = [
					'value' => (string) $option['value'],
					'label' => isset( $option['label'] ) ? (string) $option['label'] : (string) $option['value'],
				];
				continue;
			}
			if ( is_scalar( $option ) ) {
				if ( is_int( $key ) ) {
					$normalized[] = [
						'value' => (string) $option,
						'label' => (string) $option,
					];
				} else {
					$normalized[] = [
						'value' => (string) $key,
						'label' => (string) $option,
					];
				}
			}
		}
		return $normalized;
	}
	protected static function option_values( $options ): array {
		return array_map(
			'strval',
			array_column( self::normalize_options( $options ), 'value' )
		);
	}
	protected static function option_label( $options, $value ): string {
		$value = (string) $value;
		foreach ( self::normalize_options( $options ) as $option ) {
			if ( (string) $option['value'] === $value ) {
				return (string) $option['label'];
			}
		}
		return $value;
	}
}
