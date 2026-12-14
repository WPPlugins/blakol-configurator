<?php
/**
 * Store of every available condition operator.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\ConditionalLogic\Operator;
defined( 'ABSPATH' ) || exit;
final class Registry {
	private array $operators = [];
	public function register( AbstractOperator $operator ): bool {
		$id = $operator->id();
		if ( '' === $id ) {
			return false;
		}
		if ( isset( $this->operators[ $id ] ) ) {
			$existing_class = get_class( $this->operators[ $id ] );
			$new_class      = get_class( $operator );
			if ( $existing_class !== $new_class ) {
				_doing_it_wrong(
					__METHOD__,
					sprintf(
						/* translators: 1: operator id, 2: existing class, 3: rejected class */
						esc_html__( 'Condition operator "%1$s" is already registered by %2$s; rejecting overwrite by %3$s.', 'blakol-configurator' ),
						esc_html( $id ),
						esc_html( $existing_class ),
						esc_html( $new_class )
					),
					'1.0.0'
				);
				return false;
			}
		}
		$this->operators[ $id ] = $operator;
		return true;
	}
	public function get( string $id ): ?AbstractOperator {
		return $this->operators[ $id ] ?? null;
	}
	public function has( string $id ): bool {
		return isset( $this->operators[ $id ] );
	}
	public function all(): array {
		return $this->operators;
	}
}
