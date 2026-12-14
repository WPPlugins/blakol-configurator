<?php
/**
 * Central store of every available display mode.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\DisplayMode;
defined( 'ABSPATH' ) || exit;
final class Registry {
	private array $modes = [];
	public function register( AbstractDisplayMode $display_mode ): bool {
		$mode = $display_mode->mode();
		if ( '' === $mode ) {
			return false;
		}
		if ( isset( $this->modes[ $mode ] ) ) {
			$existing_class = get_class( $this->modes[ $mode ] );
			$new_class      = get_class( $display_mode );
			if ( $existing_class !== $new_class ) {
				_doing_it_wrong(
					__METHOD__,
					sprintf(
						/* translators: 1: mode id, 2: existing class, 3: rejected class */
						esc_html__( 'Display mode "%1$s" is already registered by %2$s; rejecting overwrite by %3$s.', 'blakol-configurator' ),
						esc_html( $mode ),
						esc_html( $existing_class ),
						esc_html( $new_class )
					),
					'1.0.0'
				);
				return false;
			}
		}
		$this->modes[ $mode ] = $display_mode;
		return true;
	}
	public function get( string $mode ): ?AbstractDisplayMode {
		return $this->modes[ $mode ] ?? null;
	}
	public function has( string $mode ): bool {
		return isset( $this->modes[ $mode ] );
	}
	public function all(): array {
		return $this->modes;
	}
}
