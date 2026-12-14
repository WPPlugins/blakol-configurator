<?php
/**
 * The central store of every available field type.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes;
defined( 'ABSPATH' ) || exit;
final class Registry {
	private array $types = [];
	public function register( AbstractFieldType $field_type ): bool {
		$type = $field_type->type();
		if ( '' === $type ) {
			return false;
		}
		if ( isset( $this->types[ $type ] ) ) {
			$existing_class = get_class( $this->types[ $type ] );
			$new_class      = get_class( $field_type );
			if ( $existing_class !== $new_class ) {
				_doing_it_wrong(
					__METHOD__,
					sprintf(
						/* translators: 1: field-type id, 2: existing class, 3: rejected class */
						esc_html__( 'Field type "%1$s" is already registered by %2$s; rejecting overwrite by %3$s.', 'blakol-configurator' ),
						esc_html( $type ),
						esc_html( $existing_class ),
						esc_html( $new_class )
					),
					'1.0.0'
				);
				return false;
			}
		}
		$this->types[ $type ] = $field_type;
		return true;
	}
	public function get( string $type ): ?AbstractFieldType {
		return $this->types[ $type ] ?? null;
	}
	public function has( string $type ): bool {
		return isset( $this->types[ $type ] );
	}
	public function all(): array {
		return $this->types;
	}
}
