<?php
/**
 * Minimal dependency-injection container.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator;
defined( 'ABSPATH' ) || exit;
final class Container {
	private array $factories = [];
	private array $resolved = [];
	public function set( string $id, callable $factory ): void {
		$this->factories[ $id ] = $factory;
		unset( $this->resolved[ $id ] );
	}
	public function share( string $id, $service ): void {
		$this->resolved[ $id ] = $service;
		unset( $this->factories[ $id ] );
	}
	public function get( string $id ) {
		if ( array_key_exists( $id, $this->resolved ) ) {
			return $this->resolved[ $id ];
		}
		if ( ! isset( $this->factories[ $id ] ) ) {
			throw new \InvalidArgumentException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- internal exception, never rendered as HTML.
				sprintf( 'Service "%s" is not registered in the container.', $id )
			);
		}
		$instance              = ( $this->factories[ $id ] )( $this );
		$this->resolved[ $id ] = $instance;
		return $instance;
	}
	public function has( string $id ): bool {
		return isset( $this->factories[ $id ] ) || array_key_exists( $id, $this->resolved );
	}
}
